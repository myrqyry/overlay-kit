//! Single-threaded, bounded hardware qualification only. Fatal driver
//! errors abort this disposable executable, not a production OBS plugin.
use super::{
    ColorScheme, DocumentConfig, FixtureArtwork, HtmlDocument, KeyedDocument, Viewport, paint_scene,
};
use ash::vk;
use std::{
    cell::Cell,
    ffi::c_void,
    os::fd::{FromRawFd, IntoRawFd, OwnedFd},
    time::Duration,
};
use wgpu::hal::{api::Vulkan, vulkan::TextureMemory};
const W: u32 = 640;
const H: u32 = 360;
const WAIT: Duration = Duration::from_secs(5);
const RANGE: vk::ImageSubresourceRange = vk::ImageSubresourceRange {
    aspect_mask: vk::ImageAspectFlags::COLOR,
    base_mip_level: 0,
    level_count: 1,
    base_array_layer: 0,
    layer_count: 1,
};
#[repr(C)]
pub struct Export {
    allocation_size: u64,
    memory_fd: i32,
    semaphore_fd: i32,
}
struct Frame {
    texture: wgpu::Texture,
    semaphore: vk::Semaphore,
}
// The slot generation is assigned by the producer, never by the consumer.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum SlotState {
    Available,
    External(u64),
    Returned(u64),
}
impl SlotState {
    fn publish(&mut self, g: u64) -> bool {
        if *self != Self::Available || g == 0 {
            return false;
        }
        *self = Self::External(g);
        true
    }
    fn returned(&mut self, g: u64) -> bool {
        if *self != Self::External(g) {
            return false;
        }
        *self = Self::Returned(g);
        true
    }
    fn acquired(&mut self, g: u64) -> bool {
        if *self != Self::Returned(g) {
            return false;
        }
        *self = Self::Available;
        true
    }
}
struct Allocation {
    texture: wgpu::Texture,
    image: vk::Image,
    memory: vk::DeviceMemory,
    size: u64,
}
struct Slot {
    raw: ash::Device,
    allocation: Allocation,
    ready: vk::Semaphore,
    returned: vk::Semaphore,
    state: SlotState,
}
impl Drop for Slot {
    fn drop(&mut self) {
        // Startup rollback or explicitly drained slots only.
        unsafe {
            if self.ready != vk::Semaphore::null() {
                self.raw.destroy_semaphore(self.ready, None);
            }
            if self.returned != vk::Semaphore::null() {
                self.raw.destroy_semaphore(self.returned, None);
            }
        }
    }
}
#[repr(C)]
pub struct SlotExport {
    allocation_size: u64,
    memory_fd: i32,
    ready_fd: i32,
    returned_fd: i32,
    reserved: u32,
}
const SLOT_COUNT: usize = 2;
struct Readback {
    texture: wgpu::Texture,
    buffer: wgpu::Buffer,
    stride: u32,
}
struct Context {
    readback: Option<Readback>,
    width: u32,
    height: u32,
    renderer: vello::Renderer,
    document: KeyedDocument,
    retained: bool,
    frame: Option<Frame>,
    slots: Vec<Slot>,
    generation: u64,
    submit_fault: Cell<u32>,
    queue: wgpu::Queue,
    device: wgpu::Device,
    raw: ash::Device,
    instance: ash::Instance,
    physical: vk::PhysicalDevice,
    raw_queue: vk::Queue,
    family: u32,
    pool: vk::CommandPool,
}
impl Context {
    fn open(uuid: &[u8], width: u32, height: u32) -> Option<Self> {
        let mut desc = wgpu::InstanceDescriptor::new_without_display_handle();
        desc.backends = wgpu::Backends::VULKAN;
        let instance = wgpu::Instance::new(desc);
        for adapter in pollster::block_on(instance.enumerate_adapters(wgpu::Backends::VULKAN)) {
            let hal = unsafe { adapter.as_hal::<Vulkan>() }?;
            let raw_instance = hal.shared_instance().raw_instance().clone();
            let physical = hal.raw_physical_device();
            let mut id = vk::PhysicalDeviceIDProperties::default();
            let mut props = vk::PhysicalDeviceProperties2::default().push_next(&mut id);
            unsafe { raw_instance.get_physical_device_properties2(physical, &mut props) };
            if id.device_uuid != uuid {
                continue;
            }
            if !hal
                .physical_device_capabilities()
                .supports_extension(ash::khr::external_memory_fd::NAME)
                || !hal
                    .physical_device_capabilities()
                    .supports_extension(ash::khr::external_semaphore_fd::NAME)
            {
                return None;
            }
            let mut external = vk::PhysicalDeviceExternalImageFormatInfo::default()
                .handle_type(vk::ExternalMemoryHandleTypeFlags::OPAQUE_FD);
            let info = vk::PhysicalDeviceImageFormatInfo2::default()
                .push_next(&mut external)
                .format(vk::Format::R8G8B8A8_UNORM)
                .ty(vk::ImageType::TYPE_2D)
                .tiling(vk::ImageTiling::OPTIMAL)
                .usage(Self::usage());
            let mut ext_props = vk::ExternalImageFormatProperties::default();
            let mut format = vk::ImageFormatProperties2::default().push_next(&mut ext_props);
            if unsafe {
                raw_instance.get_physical_device_image_format_properties2(
                    physical,
                    &info,
                    &mut format,
                )
            }
            .is_err()
                || !ext_props
                    .external_memory_properties
                    .external_memory_features
                    .contains(vk::ExternalMemoryFeatureFlags::EXPORTABLE)
            {
                return None;
            }
            let sem_info = vk::PhysicalDeviceExternalSemaphoreInfo::default()
                .handle_type(vk::ExternalSemaphoreHandleTypeFlags::OPAQUE_FD);
            let mut sem_props = vk::ExternalSemaphoreProperties::default();
            unsafe {
                raw_instance.get_physical_device_external_semaphore_properties(
                    physical,
                    &sem_info,
                    &mut sem_props,
                )
            };
            if !sem_props
                .external_semaphore_features
                .contains(vk::ExternalSemaphoreFeatureFlags::EXPORTABLE)
            {
                return None;
            }
            let desc = wgpu::DeviceDescriptor {
                label: Some("Blitz interop test"),
                memory_hints: wgpu::MemoryHints::MemoryUsage,
                ..Default::default()
            };
            let opened = unsafe {
                hal.open_with_callback(
                    desc.required_features,
                    &desc.required_limits,
                    &desc.memory_hints,
                    Some(Box::new(|args| {
                        if !args
                            .extensions
                            .contains(&ash::khr::external_semaphore_fd::NAME)
                        {
                            args.extensions.push(ash::khr::external_semaphore_fd::NAME);
                        }
                    })),
                )
            }
            .ok()?;
            drop(hal);
            let (device, queue) = unsafe { adapter.create_device_from_hal(opened, &desc) }.ok()?;
            let hal = unsafe { device.as_hal::<Vulkan>() }?;
            if !hal
                .enabled_device_extensions()
                .contains(&ash::khr::external_semaphore_fd::NAME)
            {
                return None;
            }
            let raw = hal.raw_device().clone();
            let raw_queue = hal.raw_queue();
            let family = hal.queue_family_index();
            drop(hal);
            let renderer = vello::Renderer::new(
                &device,
                vello::RendererOptions {
                    antialiasing_support: vello::AaSupport::area_only(),
                    ..Default::default()
                },
            )
            .ok()?;
            let pool = unsafe {
                raw.create_command_pool(
                    &vk::CommandPoolCreateInfo::default().queue_family_index(family),
                    None,
                )
            }
            .ok()?;
            eprintln!("Matched wgpu Vulkan device: {}", adapter.get_info().name);
            return Some(Self {
                renderer,
                readback: None,
                width,
                height,
                document: KeyedDocument::new(width, height),
                retained: true,
                frame: None,
                slots: Vec::new(),
                generation: 0,
                submit_fault: Cell::new(0),
                queue,
                device,
                raw,
                instance: raw_instance,
                physical,
                raw_queue,
                family,
                pool,
            });
        }
        None
    }
    fn usage() -> vk::ImageUsageFlags {
        vk::ImageUsageFlags::STORAGE
            | vk::ImageUsageFlags::SAMPLED
            | vk::ImageUsageFlags::TRANSFER_DST
    }
    fn poll(&self) {
        self.device
            .poll(wgpu::PollType::Wait {
                submission_index: None,
                timeout: Some(WAIT),
            })
            .unwrap();
    }
    // Exclusively owned queue, no other submitter; poll wgpu before raw work and
    // wait for this raw work before returning to wgpu. Test-only blocking producer.
    // Err is reserved for failures proven not to have submitted any work.
    // In-flight/unknown ownership errors must not be mistaken for this case.
    unsafe fn submit(
        &self,
        signal: Option<vk::Semaphore>,
        record: impl FnOnce(vk::CommandBuffer),
    ) -> Result<(), vk::Result> {
        unsafe { self.submit_sync(None, signal, record) }
    }
    unsafe fn submit_sync(
        &self,
        wait: Option<vk::Semaphore>,
        signal: Option<vk::Semaphore>,
        record: impl FnOnce(vk::CommandBuffer),
    ) -> Result<(), vk::Result> {
        unsafe {
            let cmd = self.raw.allocate_command_buffers(
                &vk::CommandBufferAllocateInfo::default()
                    .command_pool(self.pool)
                    .level(vk::CommandBufferLevel::PRIMARY)
                    .command_buffer_count(1),
            )?[0];
            let cmds = [cmd];
            let prepare = (|| {
                self.raw.begin_command_buffer(
                    cmd,
                    &vk::CommandBufferBeginInfo::default()
                        .flags(vk::CommandBufferUsageFlags::ONE_TIME_SUBMIT),
                )?;
                record(cmd);
                self.raw.end_command_buffer(cmd)?;
                let mode = self.submit_fault.get();
                if self.generation >= 1
                    && ((mode == 1 && signal.is_some()) || (mode == 2 && wait.is_some()))
                {
                    self.submit_fault.set(0);
                    eprintln!(
                        "Blitz injected {} submission setup failure before queue submit",
                        if mode == 1 { "forward" } else { "reverse" }
                    );
                    return Err(vk::Result::ERROR_OUT_OF_HOST_MEMORY);
                }
                self.raw.create_fence(&vk::FenceCreateInfo::default(), None)
            })();
            let fence = match prepare {
                Ok(fence) => fence,
                Err(e) => {
                    self.raw.free_command_buffers(self.pool, &cmds);
                    return Err(e);
                }
            };
            let signals: Vec<_> = signal.into_iter().collect();
            let waits: Vec<_> = wait.into_iter().collect();
            let stages = vec![vk::PipelineStageFlags::ALL_COMMANDS; waits.len()];
            let submit = vk::SubmitInfo::default()
                .command_buffers(&cmds)
                .wait_semaphores(&waits)
                .wait_dst_stage_mask(&stages)
                .signal_semaphores(&signals);
            match self.raw.queue_submit(self.raw_queue, &[submit], fence) {
                Ok(()) => {}
                // Vulkan specifies no state/content changes for these errors;
                // device loss and other unknown outcomes are not recoverable here.
                Err(
                    e @ (vk::Result::ERROR_OUT_OF_HOST_MEMORY
                    | vk::Result::ERROR_OUT_OF_DEVICE_MEMORY),
                ) => {
                    self.raw.destroy_fence(fence, None);
                    self.raw.free_command_buffers(self.pool, &cmds);
                    return Err(e);
                }
                Err(e) => panic!("GPU queue ownership uncertain: {e:?}"),
            }
            let injected =
                self.generation >= 1 && self.submit_fault.get() == 3 && !signals.is_empty();
            let first = if injected {
                self.submit_fault.set(0);
                eprintln!("Blitz injected first fence TIMEOUT after real submission");
                Err(vk::Result::TIMEOUT)
            } else {
                self.raw.wait_for_fences(&[fence], true, 5_000_000_000)
            };
            match first {
                Ok(()) => {}
                Err(vk::Result::TIMEOUT) => {
                    // Never submit again or free the command buffer while pending.
                    self.raw
                        .wait_for_fences(&[fence], true, 5_000_000_000)
                        .expect("GPU fence completion still uncertain");
                    eprintln!("Blitz fence retry confirmed original submission completed");
                }
                Err(e) => panic!("GPU fence ownership uncertain: {e:?}"),
            }
            self.raw.destroy_fence(fence, None);
            self.raw.free_command_buffers(self.pool, &cmds);
            Ok(())
        }
    }
    fn try_allocate(&self) -> Option<Allocation> {
        self.poll();
        unsafe {
            let mut external = vk::ExternalMemoryImageCreateInfo::default()
                .handle_types(vk::ExternalMemoryHandleTypeFlags::OPAQUE_FD);
            let extent = vk::Extent3D {
                width: self.width,
                height: self.height,
                depth: 1,
            };
            let image = self
                .raw
                .create_image(
                    &vk::ImageCreateInfo::default()
                        .push_next(&mut external)
                        .image_type(vk::ImageType::TYPE_2D)
                        .format(vk::Format::R8G8B8A8_UNORM)
                        .extent(extent)
                        .mip_levels(1)
                        .array_layers(1)
                        .samples(vk::SampleCountFlags::TYPE_1)
                        .tiling(vk::ImageTiling::OPTIMAL)
                        .usage(Self::usage())
                        .sharing_mode(vk::SharingMode::EXCLUSIVE),
                    None,
                )
                .ok()?;
            let req = self.raw.get_image_memory_requirements(image);
            let props = self
                .instance
                .get_physical_device_memory_properties(self.physical);
            let index = (0..props.memory_type_count).find(|i| {
                req.memory_type_bits & (1 << i) != 0
                    && props.memory_types[*i as usize]
                        .property_flags
                        .contains(vk::MemoryPropertyFlags::DEVICE_LOCAL)
            });
            let Some(index) = index else {
                self.raw.destroy_image(image, None);
                return None;
            };
            let mut dedicated = vk::MemoryDedicatedAllocateInfo::default().image(image);
            let mut export = vk::ExportMemoryAllocateInfo::default()
                .handle_types(vk::ExternalMemoryHandleTypeFlags::OPAQUE_FD);
            let memory = match self.raw.allocate_memory(
                &vk::MemoryAllocateInfo::default()
                    .push_next(&mut dedicated)
                    .push_next(&mut export)
                    .allocation_size(req.size)
                    .memory_type_index(index),
                None,
            ) {
                Ok(memory) => memory,
                Err(err) => {
                    eprintln!("Blitz allocation failed: {err:?}");
                    self.raw.destroy_image(image, None);
                    return None;
                }
            };
            if let Err(err) = self.raw.bind_image_memory(image, memory, 0) {
                eprintln!("Blitz bind failed: {err:?}");
                self.raw.destroy_image(image, None);
                self.raw.free_memory(memory, None);
                return None;
            }
            // Initialize before wrapping, with an explicitly known tracked layout.
            if let Err(e) = self.submit(None, |cmd| {
                let barrier = vk::ImageMemoryBarrier::default()
                    .old_layout(vk::ImageLayout::UNDEFINED)
                    .new_layout(vk::ImageLayout::TRANSFER_DST_OPTIMAL)
                    .src_queue_family_index(vk::QUEUE_FAMILY_IGNORED)
                    .dst_queue_family_index(vk::QUEUE_FAMILY_IGNORED)
                    .dst_access_mask(vk::AccessFlags::TRANSFER_WRITE)
                    .image(image)
                    .subresource_range(RANGE);
                self.raw.cmd_pipeline_barrier(
                    cmd,
                    vk::PipelineStageFlags::TOP_OF_PIPE,
                    vk::PipelineStageFlags::TRANSFER,
                    vk::DependencyFlags::empty(),
                    &[],
                    &[],
                    &[barrier],
                );
                self.raw.cmd_clear_color_image(
                    cmd,
                    image,
                    vk::ImageLayout::TRANSFER_DST_OPTIMAL,
                    &vk::ClearColorValue { float32: [0.; 4] },
                    &[RANGE],
                );
            }) {
                eprintln!("Blitz allocation command setup failed: {e:?}");
                self.raw.destroy_image(image, None);
                self.raw.free_memory(memory, None);
                return None;
            }
            let size = wgpu::Extent3d {
                width: self.width,
                height: self.height,
                depth_or_array_layers: 1,
            };
            let label = Some("exportable Blitz output");
            let hal_desc = wgpu::hal::TextureDescriptor {
                label,
                size,
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::Rgba8Unorm,
                usage: wgpu::TextureUses::COPY_DST
                    | wgpu::TextureUses::RESOURCE
                    | wgpu::TextureUses::STORAGE_WRITE_ONLY,
                memory_flags: wgpu::hal::MemoryFlags::empty(),
                view_formats: vec![],
            };
            let raw = self.raw.clone();
            let hal = self.device.as_hal::<Vulkan>().unwrap();
            let wrapped = hal.texture_from_raw(
                image,
                &hal_desc,
                Some(Box::new(move || {
                    raw.destroy_image(image, None);
                    raw.free_memory(memory, None);
                })),
                TextureMemory::External,
            );
            drop(hal);
            let texture = self.device.create_texture_from_hal::<Vulkan>(
                wrapped,
                &wgpu::TextureDescriptor {
                    label,
                    size,
                    mip_level_count: 1,
                    sample_count: 1,
                    dimension: wgpu::TextureDimension::D2,
                    format: wgpu::TextureFormat::Rgba8Unorm,
                    usage: wgpu::TextureUsages::COPY_DST
                        | wgpu::TextureUsages::TEXTURE_BINDING
                        | wgpu::TextureUsages::STORAGE_BINDING,
                    view_formats: &[],
                },
                wgpu::TextureUses::COPY_DST,
            );
            Some(Allocation {
                texture,
                image,
                memory,
                size: req.size,
            })
        }
    }
    fn try_semaphore(&self) -> Option<vk::Semaphore> {
        unsafe {
            let mut export = vk::ExportSemaphoreCreateInfo::default()
                .handle_types(vk::ExternalSemaphoreHandleTypeFlags::OPAQUE_FD);
            self.raw
                .create_semaphore(
                    &vk::SemaphoreCreateInfo::default().push_next(&mut export),
                    None,
                )
                .ok()
        }
    }
    fn semaphore(&self) -> vk::Semaphore {
        self.try_semaphore().expect("one-shot test semaphore")
    }

    fn try_memory_fd(&self, memory: vk::DeviceMemory) -> Option<i32> {
        unsafe {
            ash::khr::external_memory_fd::Device::new(&self.instance, &self.raw)
                .get_memory_fd(
                    &vk::MemoryGetFdInfoKHR::default()
                        .memory(memory)
                        .handle_type(vk::ExternalMemoryHandleTypeFlags::OPAQUE_FD),
                )
                .ok()
        }
    }
    fn memory_fd(&self, memory: vk::DeviceMemory) -> i32 {
        self.try_memory_fd(memory).expect("one-shot test memory_fd")
    }

    fn try_semaphore_fd(&self, semaphore: vk::Semaphore) -> Option<i32> {
        unsafe {
            ash::khr::external_semaphore_fd::Device::new(&self.instance, &self.raw)
                .get_semaphore_fd(
                    &vk::SemaphoreGetFdInfoKHR::default()
                        .semaphore(semaphore)
                        .handle_type(vk::ExternalSemaphoreHandleTypeFlags::OPAQUE_FD),
                )
                .ok()
        }
    }
    fn semaphore_fd(&self, semaphore: vk::Semaphore) -> i32 {
        self.try_semaphore_fd(semaphore)
            .expect("one-shot test semaphore_fd")
    }

    fn release(
        &mut self,
        scene: &vello::Scene,
        texture: &wgpu::Texture,
        image: vk::Image,
        semaphore: vk::Semaphore,
    ) -> Result<(), vk::Result> {
        self.paint_scene(scene, texture);
        // Let wgpu own the transition and finish ALL submissions. From this point
        // the wrapper is not used by wgpu until an explicit reverse acquire.
        let mut encoder = self.device.create_command_encoder(&Default::default());
        encoder.transition_resources(
            std::iter::empty(),
            std::iter::once(wgpu::TextureTransition {
                texture,
                selector: None,
                state: wgpu::TextureUses::RESOURCE,
            }),
        );
        self.queue.submit([encoder.finish()]);
        self.poll();
        unsafe {
            self.submit(Some(semaphore), |cmd| {
                let barrier = vk::ImageMemoryBarrier::default()
                    .src_access_mask(vk::AccessFlags::MEMORY_WRITE | vk::AccessFlags::MEMORY_READ)
                    .old_layout(vk::ImageLayout::SHADER_READ_ONLY_OPTIMAL)
                    .new_layout(vk::ImageLayout::SHADER_READ_ONLY_OPTIMAL)
                    .src_queue_family_index(self.family)
                    .dst_queue_family_index(vk::QUEUE_FAMILY_EXTERNAL)
                    .image(image)
                    .subresource_range(RANGE);
                self.raw.cmd_pipeline_barrier(
                    cmd,
                    vk::PipelineStageFlags::ALL_COMMANDS,
                    vk::PipelineStageFlags::BOTTOM_OF_PIPE,
                    vk::DependencyFlags::empty(),
                    &[],
                    &[],
                    &[barrier],
                );
            })
        }
    }
    fn render(&mut self, html: &str) -> Export {
        assert!(self.frame.is_none() && self.slots.is_empty());
        let allocation = self.try_allocate().expect("one-shot test allocation");
        let semaphore = self.semaphore();
        let scene = Self::fresh_scene(html, self.width, self.height);
        self.release(&scene, &allocation.texture, allocation.image, semaphore)
            .expect("one-shot release");
        let result = Export {
            allocation_size: allocation.size,
            memory_fd: self.memory_fd(allocation.memory),
            semaphore_fd: self.semaphore_fd(semaphore),
        };
        self.frame = Some(Frame {
            texture: allocation.texture,
            semaphore,
        });
        result
    }
    fn init_slots(&mut self, inject_failure: bool) -> Option<[SlotExport; SLOT_COUNT]> {
        if self.frame.is_some() || !self.slots.is_empty() || self.readback.is_some() {
            return None;
        }
        // No external imports or published generations until the whole pool
        // succeeds. Locals own all Vulkan semaphores and exported descriptors.
        let mut slots = Vec::with_capacity(SLOT_COUNT);
        let mut exports = Vec::with_capacity(SLOT_COUNT);
        for index in 0..SLOT_COUNT {
            let allocation = self.try_allocate()?;
            let mut slot = Slot {
                raw: self.raw.clone(),
                allocation,
                ready: vk::Semaphore::null(),
                returned: vk::Semaphore::null(),
                state: SlotState::Available,
            };
            slot.ready = self.try_semaphore()?;
            slot.returned = self.try_semaphore()?;
            let memory =
                unsafe { OwnedFd::from_raw_fd(self.try_memory_fd(slot.allocation.memory)?) };
            // Simulate an export failure after one full slot and a second
            // partially exported slot, so rollback exercises real allocations.
            if inject_failure && index == 1 {
                eprintln!("Blitz injected startup FD export failure");
                return None;
            }
            let ready = unsafe { OwnedFd::from_raw_fd(self.try_semaphore_fd(slot.ready)?) };
            let returned = unsafe { OwnedFd::from_raw_fd(self.try_semaphore_fd(slot.returned)?) };
            exports.push((slot.allocation.size, memory, ready, returned));
            slots.push(slot);
        }
        self.slots = slots;
        let mut exports = exports.into_iter();
        Some(std::array::from_fn(|_| {
            let (allocation_size, memory, ready, returned) = exports.next().unwrap();
            SlotExport {
                allocation_size,
                memory_fd: memory.into_raw_fd(),
                ready_fd: ready.into_raw_fd(),
                returned_fd: returned.into_raw_fd(),
                reserved: 0,
            }
        }))
    }
    fn acquire_slot(&mut self, index: usize) -> Result<(), vk::Result> {
        let slot = &self.slots[index];
        let SlotState::Returned(g) = slot.state else {
            return Ok(());
        };
        let image = slot.allocation.image;
        let returned = slot.returned;
        // GL signals only after its last sample. Acquire the exact same layout
        // that wgpu still tracks, then and only then let wgpu use this image.
        self.poll();
        unsafe {
            self.submit_sync(Some(returned), None, |cmd| {
                let barrier = vk::ImageMemoryBarrier::default()
                    .dst_access_mask(vk::AccessFlags::MEMORY_READ | vk::AccessFlags::MEMORY_WRITE)
                    .old_layout(vk::ImageLayout::SHADER_READ_ONLY_OPTIMAL)
                    .new_layout(vk::ImageLayout::SHADER_READ_ONLY_OPTIMAL)
                    .src_queue_family_index(vk::QUEUE_FAMILY_EXTERNAL)
                    .dst_queue_family_index(self.family)
                    .image(image)
                    .subresource_range(RANGE);
                self.raw.cmd_pipeline_barrier(
                    cmd,
                    vk::PipelineStageFlags::TOP_OF_PIPE,
                    vk::PipelineStageFlags::ALL_COMMANDS,
                    vk::DependencyFlags::empty(),
                    &[],
                    &[],
                    &[barrier],
                );
            })?;
        }
        assert!(self.slots[index].state.acquired(g));
        Ok(())
    }
    fn render_slot(&mut self, index: usize, html: &str) -> Result<u64, i32> {
        if matches!(
            self.slots.get(index).ok_or(1)?.state,
            SlotState::External(_)
        ) {
            return Err(1);
        }
        // Validate before ownership changes; rejected snapshots do not mutate
        // the document or consume a returned semaphore.
        let scene = if self.retained {
            self.document.update(html).ok_or(1)?;
            Self::scene(self.document.doc.as_mut().unwrap(), self.width, self.height)
        } else {
            let (_, fragment) = html.split_once("<div class=\"panel\">").ok_or(1)?;
            super::parse_rows(fragment.strip_suffix("</div></body></html>").ok_or(1)?).ok_or(1)?;
            Self::fresh_scene(html, self.width, self.height)
        };
        self.acquire_slot(index).map_err(|e| {
            eprintln!("Blitz recoverable reverse submit failure: {e:?}");
            2
        })?;
        let slot = &self.slots[index];
        let texture = slot.allocation.texture.clone();
        let image = slot.allocation.image;
        let ready = slot.ready;
        self.release(&scene, &texture, image, ready).map_err(|e| {
            eprintln!("Blitz recoverable forward submit failure: {e:?}");
            2
        })?;
        self.generation = self.generation.checked_add(1).unwrap();
        assert!(self.slots[index].state.publish(self.generation));
        Ok(self.generation)
    }
    fn drain_slots(&mut self) -> bool {
        if self.slots.len() != SLOT_COUNT
            || self
                .slots
                .iter()
                .any(|s| matches!(s.state, SlotState::External(_)))
        {
            return false;
        }
        for i in 0..SLOT_COUNT {
            if let Err(e) = self.acquire_slot(i) {
                eprintln!("Blitz reverse drain setup retry: {e:?}");
                if self.acquire_slot(i).is_err() {
                    return false;
                }
            }
        }
        true
    }
    fn destroy_slots(&mut self) -> bool {
        if self.slots.len() != SLOT_COUNT
            || self.slots.iter().any(|s| s.state != SlotState::Available)
        {
            return false;
        }
        // Caller has already deleted all GL imports after the drain.
        self.slots.clear();
        self.poll();
        true
    }
    fn fresh_scene(html: &str, width: u32, height: u32) -> vello::Scene {
        let mut doc = HtmlDocument::from_html(
            html,
            DocumentConfig {
                viewport: Some(Viewport::new(width, height, 1., ColorScheme::Light)),
                net_provider: Some(std::sync::Arc::new(FixtureArtwork)),
                ..Default::default()
            },
        );
        for _ in 0..3 {
            doc.resolve(0.);
        }
        Self::scene(&mut doc, width, height)
    }
    fn scene(doc: &mut HtmlDocument, width: u32, height: u32) -> vello::Scene {
        let mut scene = vello::Scene::new();
        paint_scene(
            &mut anyrender_vello::VelloScenePainter::new(&mut scene),
            doc.as_mut(),
            1.,
            width,
            height,
            0,
            0,
        );
        scene
    }
    fn paint_scene(&mut self, scene: &vello::Scene, texture: &wgpu::Texture) {
        let view = texture.create_view(&Default::default());
        self.renderer
            .render_to_texture(
                &self.device,
                &self.queue,
                &scene,
                &view,
                &vello::RenderParams {
                    base_color: vello::peniko::Color::TRANSPARENT,
                    width: self.width,
                    height: self.height,
                    antialiasing_method: vello::AaConfig::Area,
                },
            )
            .unwrap();
        drop(view);
    }
    fn new_readback(&self) -> Readback {
        let size = wgpu::Extent3d {
            width: self.width,
            height: self.height,
            depth_or_array_layers: 1,
        };
        let texture = self.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("ordinary readback texture"),
            size,
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let row = self.width * 4;
        let stride =
            row.div_ceil(wgpu::COPY_BYTES_PER_ROW_ALIGNMENT) * wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let buf = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ordinary readback buffer"),
            size: u64::from(stride * self.height),
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });
        Readback {
            texture,
            buffer: buf,
            stride,
        }
    }
    fn copy_readback(&self, target: &Readback, out: &mut [u8]) {
        let row = (self.width * 4) as usize;
        let stride = target.stride;
        let size = wgpu::Extent3d {
            width: self.width,
            height: self.height,
            depth_or_array_layers: 1,
        };
        let texture = &target.texture;
        let buf = &target.buffer;
        let mut e = self.device.create_command_encoder(&Default::default());
        e.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo {
                texture,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            wgpu::TexelCopyBufferInfo {
                buffer: buf,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(stride),
                    rows_per_image: Some(self.height),
                },
            },
            size,
        );
        self.queue.submit([e.finish()]);
        let (tx, rx) = std::sync::mpsc::channel();
        buf.slice(..).map_async(wgpu::MapMode::Read, move |r| {
            tx.send(r).unwrap();
        });
        self.poll();
        rx.recv_timeout(WAIT).unwrap().unwrap();
        {
            let mapped = buf.slice(..).get_mapped_range().unwrap();
            for (source, dest) in mapped
                .chunks_exact(stride as usize)
                .zip(out.chunks_exact_mut(row))
            {
                dest.copy_from_slice(&source[..row]);
            }
        }
        buf.unmap();
    }
    // Fresh independent document/allocations retained as the comparison oracle.
    fn reference(&mut self, html: &str) -> Vec<u8> {
        assert!(self.frame.is_none());
        let target = self.new_readback();
        let scene = Self::fresh_scene(html, self.width, self.height);
        self.paint_scene(&scene, &target.texture);
        let mut output = vec![0; (self.width * self.height * 4) as usize];
        self.copy_readback(&target, &mut output);
        output
    }
    // Only the isolated worker uses this entry point. No external imports,
    // texture ownership transitions or concurrent mapped buffer access.
    fn retained_readback(&mut self, html: &str, out: &mut [u8]) -> bool {
        let Some(changed) = self.document.update(html) else {
            return false;
        };
        let _ = changed; // even identical content is painted into a complete frame
        let target = self.readback.take().unwrap_or_else(|| self.new_readback());
        let scene = Self::scene(self.document.doc.as_mut().unwrap(), self.width, self.height);
        self.paint_scene(&scene, &target.texture);
        self.copy_readback(&target, out);
        self.readback = Some(target);
        true
    }
    fn retire(&mut self) -> bool {
        if let Some(frame) = self.frame.take() {
            unsafe {
                self.raw.destroy_semaphore(frame.semaphore, None);
            }
            drop(frame.texture);
            self.poll();
            true
        } else {
            false
        }
    }
}
impl Drop for Context {
    fn drop(&mut self) {
        assert!(self.frame.is_none() && self.slots.is_empty());
        self.poll();
        unsafe {
            self.raw.destroy_command_pool(self.pool, None);
        }
    }
}
// Test executable exits on panic; never unwind through C or continue an
// uncertain Vulkan ownership state. Unsupported capability is a clean null.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_open(uuid: *const u8) -> *mut c_void {
    unsafe { blitz_gpu_open_sized(uuid, W, H) }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_open_sized(
    uuid: *const u8,
    width: u32,
    height: u32,
) -> *mut c_void {
    if uuid.is_null() || !(1..=1280).contains(&width) || !(1..=720).contains(&height) {
        return std::ptr::null_mut();
    }
    match Context::open(
        unsafe { std::slice::from_raw_parts(uuid, 16) },
        width,
        height,
    ) {
        Some(c) => Box::into_raw(Box::new(c)).cast(),
        None => std::ptr::null_mut(),
    }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_render(
    ctx: *mut c_void,
    html: *const u8,
    len: usize,
    out: *mut Export,
) -> i32 {
    if ctx.is_null() || html.is_null() || out.is_null() || len == 0 || len > 65536 {
        return 1;
    }
    let c = unsafe { &mut *ctx.cast::<Context>() };
    if c.frame.is_some() || !c.slots.is_empty() || c.readback.is_some() {
        return 1;
    }
    let Ok(html) = std::str::from_utf8(unsafe { std::slice::from_raw_parts(html, len) }) else {
        return 1;
    };
    unsafe {
        out.write(c.render(html));
    }
    0
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_retire(ctx: *mut c_void) -> i32 {
    if ctx.is_null() {
        return 1;
    }
    if unsafe { &mut *ctx.cast::<Context>() }.retire() {
        0
    } else {
        1
    }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_close(ctx: *mut c_void) {
    if !ctx.is_null() {
        drop(unsafe { Box::from_raw(ctx.cast::<Context>()) });
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_reference_rgba(
    ctx: *mut c_void,
    html: *const u8,
    len: usize,
    out: *mut u8,
    out_len: usize,
) -> i32 {
    if ctx.is_null() || html.is_null() || out.is_null() || len == 0 || len > 65536 {
        return 1;
    }
    let c = unsafe { &mut *ctx.cast::<Context>() };
    if c.frame.is_some() || out_len != (c.width * c.height * 4) as usize {
        return 1;
    }
    let Ok(html) = std::str::from_utf8(unsafe { std::slice::from_raw_parts(html, len) }) else {
        return 1;
    };
    // Same canonical bounded snapshot framing as the retained producer.
    let Some((_, fragment)) = html.split_once("<div class=\"panel\">") else {
        return 1;
    };
    let Some(fragment) = fragment.strip_suffix("</div></body></html>") else {
        return 1;
    };
    if super::parse_rows(fragment).is_none() {
        return 1;
    }
    let data = c.reference(html);
    unsafe {
        std::ptr::copy_nonoverlapping(data.as_ptr(), out, out_len);
    }
    0
}

/// Exclusive worker-owned ordinary texture, never mix with external slot pool.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_retained_rgba(
    ctx: *mut c_void,
    html: *const u8,
    len: usize,
    out: *mut u8,
    out_len: usize,
) -> i32 {
    if ctx.is_null() || html.is_null() || out.is_null() || len == 0 || len > 65536 {
        return 1;
    }
    let c = unsafe { &mut *ctx.cast::<Context>() };
    if c.frame.is_some() || !c.slots.is_empty() || out_len != (c.width * c.height * 4) as usize {
        return 1;
    }
    let Ok(html) = std::str::from_utf8(unsafe { std::slice::from_raw_parts(html, len) }) else {
        return 1;
    };
    let output = unsafe { std::slice::from_raw_parts_mut(out, out_len) };
    if c.retained_readback(html, output) {
        0
    } else {
        1
    }
}

#[cfg(test)]
mod slot_tests {
    use super::*;
    #[test]
    fn generation_fences_ownership_and_rejects_stale_returns() {
        let mut state = SlotState::Available;
        assert!(state.publish(1));
        assert!(!state.publish(2));
        assert!(!state.returned(2));
        assert!(state.returned(1));
        assert!(!state.returned(1));
        assert!(!state.publish(2));
        assert!(state.acquired(1));
        assert!(!state.acquired(1));
        assert!(state.publish(2));
        assert!(!state.returned(1));
        assert!(state.returned(2));
        assert!(state.acquired(2));
    }
}

// Test-only ABI: one owner thread, two slots, explicit imported-handle lifetime.
// Return notification is valid only after GL queues its reverse signal and flush.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_slots_init(
    ctx: *mut c_void,
    out: *mut SlotExport,
    count: usize,
) -> i32 {
    unsafe { blitz_gpu_slots_init_checked(ctx, out, count, false) }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_slots_init_checked(
    ctx: *mut c_void,
    out: *mut SlotExport,
    count: usize,
    inject_failure: bool,
) -> i32 {
    if ctx.is_null() || out.is_null() || count != SLOT_COUNT {
        return 1;
    }
    let c = unsafe { &mut *ctx.cast::<Context>() };
    let Some(exports) = c.init_slots(inject_failure) else {
        return 1;
    };
    for (i, export) in exports.into_iter().enumerate() {
        unsafe {
            out.add(i).write(export);
        }
    }
    0
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_slot_render(
    ctx: *mut c_void,
    index: usize,
    html: *const u8,
    len: usize,
    generation: *mut u64,
) -> i32 {
    if ctx.is_null() || html.is_null() || generation.is_null() || len == 0 || len > 65536 {
        return 1;
    }
    let Ok(html) = std::str::from_utf8(unsafe { std::slice::from_raw_parts(html, len) }) else {
        return 1;
    };
    let c = unsafe { &mut *ctx.cast::<Context>() };
    let g = match c.render_slot(index, html) {
        Ok(g) => g,
        Err(code) => return code,
    };
    unsafe {
        generation.write(g);
    }
    0
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_slot_returned(
    ctx: *mut c_void,
    index: usize,
    generation: u64,
) -> i32 {
    if ctx.is_null() {
        return 1;
    }
    let c = unsafe { &mut *ctx.cast::<Context>() };
    if c.slots
        .get_mut(index)
        .is_some_and(|s| s.state.returned(generation))
    {
        0
    } else {
        1
    }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_slots_drain(ctx: *mut c_void) -> i32 {
    if ctx.is_null() {
        return 1;
    }
    if unsafe { &mut *ctx.cast::<Context>() }.drain_slots() {
        0
    } else {
        1
    }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_slots_destroy(ctx: *mut c_void) -> i32 {
    if ctx.is_null() {
        return 1;
    }
    if unsafe { &mut *ctx.cast::<Context>() }.destroy_slots() {
        0
    } else {
        1
    }
}

// Mode is selected before slot allocation. The ordinary reference is always
// rebuilt independently of the retained producer DOM.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_set_retained(ctx: *mut c_void, retained: bool) -> i32 {
    if ctx.is_null() {
        return 1;
    }
    let c = unsafe { &mut *ctx.cast::<Context>() };
    if c.frame.is_some() || !c.slots.is_empty() {
        return 1;
    }
    c.retained = retained;
    0
}

// Test-only, set on the exclusive producer owner before pool initialization.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_gpu_set_submit_fault(ctx: *mut c_void, mode: u32) -> i32 {
    if ctx.is_null() || mode > 3 {
        return 1;
    }
    let c = unsafe { &mut *ctx.cast::<Context>() };
    if c.frame.is_some() || !c.slots.is_empty() {
        return 1;
    }
    c.submit_fault.set(mode);
    0
}

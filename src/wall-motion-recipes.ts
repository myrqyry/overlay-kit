import {normalizeOptions,type OverlayOptions} from './options';
import type {WallDepthOptics} from './wall-depth-optics';
import type {WallMotionModifiers} from './wall-motion-modifiers';

type RecipeSettings=Omit<Required<WallMotionModifiers>,keyof WallDepthOptics>&Pick<OverlayOptions,'motion'|'wallField'|'wallSpeed'|'wallEnter'|'wallEnterMs'|'wallExit'|'wallExitMs'>;
export interface WallMotionRecipe {id:string;name:string;description:string;settings:Readonly<RecipeSettings>}
const recipe=(id:string,name:string,description:string,settings:Omit<RecipeSettings,'motion'|'wallField'|'wallSurfaceWarp'>&{wallSurfaceWarp?:number}):WallMotionRecipe=>Object.freeze({id,name,description,settings:Object.freeze({motion:'custom',wallField:'none',wallSurfaceWarp:0,...settings})});
export const WALL_MOTION_RECIPES:readonly WallMotionRecipe[]=Object.freeze([
 recipe('rubber-meteor','Rubber Meteor','Accelerating corkscrew, elastic impact, rebound, then slide and peel.',{wallMotionPath:'corkscrew',wallDepthDirection:'toward',wallMotionMaterial:'rubber',wallImpact:'bounce',wallMotionEase:'accelerate',wallApproachMs:1000,wallContactMs:360,wallRest:'slide',wallSpeed:1,wallEnter:'comet',wallEnterMs:300,wallExit:'rubber-peel',wallExitMs:440}),
 recipe('sticker-bomb','Sticker Bomb','Curved flight, rubber stamp, permanent adhesion until the peel exit.',{wallMotionPath:'arc',wallDepthDirection:'toward',wallMotionMaterial:'rubber',wallImpact:'stick',wallMotionEase:'accelerate',wallApproachMs:650,wallContactMs:500,wallRest:'adhere',wallSpeed:1,wallEnter:'pop',wallEnterMs:200,wallExit:'rubber-peel',wallExitMs:500}),
 recipe('arcade-ricochet','Arcade Ricochet','Zigzag travel, rigid depth bounce, settled arcade sprite.',{wallMotionPath:'zigzag',wallDepthDirection:'toward',wallMotionMaterial:'rigid',wallImpact:'bounce',wallMotionEase:'linear',wallApproachMs:850,wallContactMs:360,wallRest:'adhere',wallSpeed:1.25,wallEnter:'glitch-split',wallEnterMs:240,wallExit:'shatter',wallExitMs:320}),
 recipe('deep-space','Deep Space','Slow curved recession into a distant plane with a lingering glide.',{wallMotionPath:'arc',wallDepthDirection:'away',wallMotionMaterial:'rigid',wallImpact:'stick',wallMotionEase:'decelerate',wallApproachMs:1600,wallContactMs:700,wallRest:'slide',wallSpeed:.75,wallEnter:'fade',wallEnterMs:400,wallExit:'prism-dissolve',wallExitMs:500}),
 recipe('jelly-drop','Jelly Drop','Elastic gelatin wobble, soft depth rebounds and a slow settling slide.',{wallMotionPath:'arc',wallDepthDirection:'toward',wallMotionMaterial:'gelatin',wallSurfaceWarp:85,wallImpact:'bounce',wallMotionEase:'smooth',wallApproachMs:700,wallContactMs:360,wallRest:'slide',wallSpeed:1,wallEnter:'pop',wallEnterMs:240,wallExit:'sink',wallExitMs:380}),
 recipe('clay-splat','Clay Splat','Heavy accelerated contact, permanent squash and an adhered impression.',{wallMotionPath:'straight',wallDepthDirection:'toward',wallMotionMaterial:'clay',wallSurfaceWarp:80,wallImpact:'stick',wallMotionEase:'accelerate',wallApproachMs:500,wallContactMs:300,wallRest:'adhere',wallSpeed:1,wallEnter:'impact',wallEnterMs:200,wallExit:'rubber-peel',wallExitMs:500}),
 recipe('paper-ball','Paper Ball','Fluttering zigzag flight, compact crumple and light rebound.',{wallMotionPath:'zigzag',wallDepthDirection:'toward',wallMotionMaterial:'paper',wallSurfaceWarp:90,wallImpact:'bounce',wallMotionEase:'decelerate',wallApproachMs:1000,wallContactMs:360,wallRest:'adhere',wallSpeed:1,wallEnter:'unfurl',wallEnterMs:240,wallExit:'fold-away',wallExitMs:340}),
]);
export function applyWallMotionRecipe(current:OverlayOptions,recipe:WallMotionRecipe):OverlayOptions {
 return normalizeOptions({...current,...recipe.settings});
}

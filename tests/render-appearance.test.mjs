import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../dist/game.js';
import {Renderer} from '../dist/render.js';

test('render reuses same-kind appearance only within each frame, preserving patch commands',()=>{
 const game=new Game({},()=>.37);
 game.rows=8;game.cols=12;
 game.loadBoard(Array.from({length:8},(_,y)=>Array.from({length:12},(_,x)=>(x+y)%4+1)));
 game.tile=40;game.originX=5;game.originY=7;game.visualNow=1234;game.now=200;
 const ctx={setTransform(){},fillRect(){},save(){},restore(){},beginPath(){},rect(){},clip(){},arc(){},fill(){}};
 const renderer=new Renderer({getContext:()=>ctx});
 const originalColor=game.kindColor.bind(game);
 let colorCalls=0,textureCalls=0;
 game.kindColor=kind=>{colorCalls++;return originalColor(kind)};
 renderer.texture=(kind,family,color)=>{
   textureCalls++;
   return [kind,family,color.r,color.g,color.b];
 };
 const commands=[];
 renderer.drawPatch=(...args)=>commands.push(args);
 // The old renderer's ordinary-cell draw commands, one by one, including stereo and hint.
 const reference=()=>{
   const result=[];
   const family=game.mode==='binary'?'binary':game.family;
   const elapsed=game.hintTintStart===null?Infinity:(game.now-game.hintTintStart)/1000;
   const hint=elapsed<0?0:elapsed<.5?elapsed/.5:elapsed<4.5?1-(elapsed-.5)/4:0;
   for(let y=0;y<game.rows;y++)for(let x=0;x<game.cols;x++){
     const cell=game.board[y][x];
     const tint=originalColor(cell.kind);
     const tex=[cell.kind,family,tint.r,tint.g,tint.b];
     const shrink=game.mode==='stereo'?1-cell.kind/30:1;
     const x0=game.originX+(x+.5)*game.tile,y0=game.originY+(y+.5)*game.tile;
     const size=game.tile*shrink;
     const blur=.22+.7*(.5+.5*Math.sin(game.visualNow/1250+cell.kind*.7));
     const draw=at=>{
       result.push([tex,at,y0,size,size,cell.angle,tint.a/255,blur]);
       if(hint>0)result.push([[cell.kind,family,255,242,173],at,y0,size,size,cell.angle,hint,blur]);
     };
     draw(x0);
     if(game.mode==='stereo')draw(x0+game.halfWidth+(1-shrink)*game.tile*.45);
   }
   return result;
 };
 for(const [mode,theme,visualNow,hintStart] of [
   ['gabor','set2',1234,null],
   ['stereo','night',5678,0],
   ['binary','classic',9101,null],
   ['gabor','custom',1121,0],
 ]){
   game.mode=mode;game.theme=theme;game.visualNow=visualNow;game.hintTintStart=hintStart;
   game.patchOverride='#123456';game.colorIndex=2;
   commands.length=0;colorCalls=textureCalls=0;
   renderer.render(game);
   assert.deepEqual(commands,reference());
   assert.equal(colorCalls,4);
   assert.equal(textureCalls,hintStart===null?4:8);
 }
});

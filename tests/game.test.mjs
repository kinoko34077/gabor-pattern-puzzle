import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,DESIGN,COLORS} from '../dist/game.js';
import {samplePatch,PATCH_FAMILIES,EDGE_FIT} from '../dist/gabor.js';
function seeded(seed=1){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const forward=(g,sec)=>{for(let n=0;n<Math.ceil(sec/.05);n++)g.tick(.05)};
test('REQ-UI-001: 固定論理座標と最小行数',()=>{
 const g=new Game({},seeded());
 assert.equal(DESIGN.width,960);assert.equal(DESIGN.height,540);assert.equal(DESIGN.controlsWidth,80);
 assert.equal(g.cols,9);assert.equal(g.rows,6);assert.equal(g.tile,90);
 g.setRows(-1);assert.equal(g.rows,5);assert.equal(g.tile,108);assert.equal(g.cols,8);
 g.setRows(-99);assert.equal(g.rows,5);
 g.setRows(99);assert.equal(g.rows,16);assert.equal(g.tile,33);assert.equal(g.cols,26);
});
test('REQ-GAME-001: 初期盤面には成立済みのマッチがなく有効手がある',()=>{
 for(let n=0;n<15;n++){
   const g=new Game({},seeded(n+1));
   assert.equal(g.matchesAt({x:1,y:1}).length,0);
   assert.ok(g.findPossibleSwap());
 }
});
test('REQ-GAME-002: 有効交換で時間計測が始まり連鎖によって残り時間が増える',()=>{
 const g=new Game({},seeded(31));
 const matrix=Array.from({length:g.rows},(_,y)=>Array.from({length:g.cols},(_,x)=>(x*3+y*2)%6+1));
 matrix[0][0]=matrix[0][1]=1;matrix[0][2]=2;matrix[1][2]=1;
 g.loadBoard(matrix);
 assert.equal(g.swap({x:2,y:1},{x:2,y:0}),true);
 assert.equal(g.isPlaying,true);assert.equal(g.isBusy,true);
 forward(g,2);
 assert.ok(g.time>60,`time ${g.time} did not increase`);
 assert.ok(g.score>0);
 assert.equal(g.eventLog.some(e=>e.kind==='match'),true);
});
test('REQ-GAME-003: 隣接しないセルと盤外セルの交換を拒否する',()=>{
 const g=new Game({},seeded());
 assert.equal(g.swap({x:0,y:0},{x:2,y:0}),false);
 assert.equal(g.swap({x:0,y:0},{x:-1,y:0}),false);
 assert.equal(g.time,60);
});
test('REQ-GAME-004: モード切替で立体視の盤面幅を半分にする',()=>{
 const g=new Game({},seeded());g.cycleMode();assert.equal(g.mode,'binary');
 g.cycleMode();assert.equal(g.mode,'stereo');assert.equal(g.cols,4);
 g.cycleMode();assert.equal(g.mode,'gabor');assert.equal(g.cols,9);
});
test('REQ-HELP-001: ヒントを使うごとに時間消費が増える',()=>{
 const g=new Game({},seeded());g.hint();assert.ok(Math.abs(g.time-57)<.01);
 g.hint();assert.ok(Math.abs(g.time-53.1)<.01);
});
test('REQ-COLOR-001: 7種類の透過率と色設定を利用できる',()=>{
 const g=new Game({},seeded());
 const values=[];
 for(let i=0;i<7;i++){values.push(g.color.a);g.cycleColor()}
 assert.equal(COLORS.length,7);assert.deepEqual(values,[255,128,64,32,255,255,255]);
 assert.equal(g.colorIndex,0);
});
test('REQ-TEX-001: 14種類のガボール参数と透明な外周',()=>{
 assert.equal(PATCH_FAMILIES.normal.length,7);assert.equal(PATCH_FAMILIES.sharp.length,7);
 assert.ok(Math.abs(EDGE_FIT.sigmaX-15.529)<.001);
 for(const fam of ['normal','sharp'])for(let i=1;i<=7;i++){
   const [l,alpha]=samplePatch(i,fam,0,0);
   assert.ok(l>=0&&l<=255);assert.ok(alpha>254&&alpha<=255);
   const [,edge]=samplePatch(i,fam,49.5,49.5);
   assert.ok(edge<1,`edge ${i}/${fam} ${edge}`);
 }
});

test('REQ-GAME-005: 消去・落下・連鎖の実行順序を保持する',()=>{
 const g=new Game({},seeded(87));
 const move=g.findPossibleSwap();
 assert.ok(move);
 assert.equal(g.swap(...move),true);
 for(let i=0;i<200;i++)g.tick(.025);
 const observed=g.eventLog.map(e=>e.kind);
 assert.deepEqual(observed,['reset','swap','match','fall','match','fall']);
 const events=g.eventLog.filter(e=>e.kind==='match'||e.kind==='fall').map(e=>Math.round(e.time));
 assert.deepEqual(events,[200,400,1100,1300]);
 assert.equal(g.phase,'playing');
 assert.equal(g.isBusy,false);
});

test('REQ-PAUSE-001: 一時停止中は得点・時間・予定処理・交換・ヒントが停止し再開できる',()=>{
 const g=new Game({},seeded(52));
 const move=g.findPossibleSwap();assert.ok(move);
 assert.equal(g.swap(...move),true);
 g.tick(.08); // 交換中のまま一時停止
 const saved={now:g.now,time:g.time,score:g.score,visualNow:g.visualNow,events:g.eventLog.length};
 g.paused=true;
 forward(g,3);
 assert.equal(g.now,saved.now);assert.equal(g.time,saved.time);
 assert.equal(g.score,saved.score);assert.equal(g.eventLog.length,saved.events);
 assert.ok(g.visualNow>saved.visualNow,'停止中も模様は描画できる');
 assert.equal(g.swap(...move),false);assert.equal(g.hint(),false);
 g.paused=false;forward(g,2);
 assert.ok(g.now>saved.now);assert.ok(g.score>saved.score);
 assert.equal(g.isBusy,false);
});
test('REQ-SESSION-001: ゲームの終了は待機に戻り、再操作で新規開始する',()=>{
 const g=new Game({},seeded(12));
 const move=g.findPossibleSwap();assert.ok(move);
 g.swap(...move);forward(g,1);assert.ok(g.score>0);
 g.paused=true;g.restart();
 assert.equal(g.phase,'ready');assert.equal(g.startedAt,null);
 assert.equal(g.isBusy,false);assert.equal(g.paused,false);
 assert.equal(g.score,0);assert.equal(g.time,g.roundSeconds);
 assert.ok(g.findPossibleSwap());
 g.swap(...g.findPossibleSwap());assert.equal(g.isPlaying,true);
});
test('REQ-VISUAL-001: 待機中から渦巻き配置が存在し、開始・停止に関わらず向きが変わる',()=>{
 const g=new Game({},seeded(79));
 const before=g.board.flat().map(c=>c.angle);
 assert.ok(new Set(before.map(v=>Math.round(v))).size>4,'初期状態は放射状の角度配置');
 assert.equal(g.phase,'ready');
 g.tick(.05);g.tick(.05);
 assert.ok(g.board.flat().some((c,i)=>c.angle!==before[i]),'待機状態で回転を始める');
 const angle=g.board[0][0].angle,visual=g.visualNow;
 g.paused=true;g.tick(.1);
 assert.notEqual(g.board[0][0].angle,angle,'停止中も模様角度は変わる');
 assert.ok(g.visualNow>visual);
});

test('REQ-VISUAL-002: 長い待機後に開始しても渦巻き演出が最初から現れる',()=>{
 const g=new Game({},seeded(34));
 forward(g,35);
 assert.equal(g.phase,'ready');
 g.start();
 assert.equal(g.phase,'playing');
 const before=g.board[0][0].angle;
 g.tick(.05);g.tick(.05);
 assert.notEqual(g.board[0][0].angle,before);
 assert.ok(new Set(g.board.flat().map(c=>Math.round(c.angle))).size>4);
});

// 旧実装の全盤面走査と端点フィルターを比較基準にする。
const through=(groups,p)=>groups.filter(m=>m.cells.some(q=>q.x===p.x&&q.y===p.y));
function fullScanPossibleSwap(g){
 for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++){
   const a={x,y};
   for(const b of [{x:x+1,y},{x,y:y+1}]){
     if(!g.inside(b)||g.at(a)?.kind===g.at(b)?.kind)continue;
     g.exchange(a,b);
     const yes=through(g.matches(),a).length+through(g.matches(),b).length>0;
     g.exchange(a,b);
     if(yes)return [a,b];
   }
 }
 return null;
}
test('scoped match scans preserve full-scan results and first swap, including existing matches and null cells',()=>{
 for(let seed=1;seed<=64;seed++){
   const random=seeded(seed),g=new Game({},random);
   g.loadBoard(Array.from({length:g.rows},()=>Array.from({length:g.cols},()=>1+Math.floor(random()*5))));
   if(seed%3===0)g.board[1][1]=null;
   const groups=g.matches(),before=g.board.map(row=>row.slice());
   for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++){
     const p={x,y};assert.deepEqual(g.matchesAt(p),through(groups,p));
   }
   for(const p of [{x:-1,y:0},{x:0,y:g.rows},{x:0.5,y:1}]){
     assert.deepEqual(g.matchesAt(p),[]);
   }
   assert.deepEqual(g.findPossibleSwap(),fullScanPossibleSwap(g));
   assert.deepEqual(g.board,before);
   for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++)assert.equal(g.board[y][x],before[y][x]);
 }
});
test('no-move search eliminates unrelated cell reads without changing the result',()=>{
 const g=new Game({rows:16},seeded(3));
 g.loadBoard(Array.from({length:g.rows},(_,y)=>Array.from({length:g.cols},(_,x)=>(x+2*y)%5+1)));
 const before=g.board.map(row=>row.slice());
 let reads=0;
 g.board=g.board.map(row=>new Proxy(row,{get(target,key,receiver){
   if(typeof key==='string'&&/^[0-9]+$/.test(key))reads++;
   return Reflect.get(target,key,receiver);
 }}));
 assert.equal(fullScanPossibleSwap(g),null);
 const oldReads=reads;reads=0;
 assert.equal(g.findPossibleSwap(),null);
 const scopedReads=reads;
 assert.ok(oldReads>0&&scopedReads>0&&scopedReads<oldReads/4,`cell reads ${oldReads} -> ${scopedReads}`);
 assert.deepEqual(g.board,before);
 console.log(`swap-search cell reads: ${oldReads} -> ${scopedReads}`);
});

function scopedPossibleSwap(g){
 for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++){
   const a={x,y};for(const b of [{x:x+1,y},{x,y:y+1}]){
     if(!g.inside(b)||g.at(a)?.kind===g.at(b)?.kind)continue;
     g.exchange(a,b);const yes=g.matches([a,b]).length>0;g.exchange(a,b);
     if(yes)return [a,b];
   }
 }
 return null;
}
test('boolean candidate detection matches scoped groups for every adjacent swap',()=>{
 let checked=0;
 for(let seed=1;seed<=64;seed++){
   const random=seeded(seed),g=new Game({},random);
   g.loadBoard(Array.from({length:g.rows},()=>Array.from({length:g.cols},()=>1+Math.floor(random()*5))));
   if(seed%3===0)g.board[1][1]=null;
   if(seed%5===0)for(let x=0;x<5;x++)g.board[0][x].kind=1;
   const before=g.board.map(row=>row.slice());
   for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++){
     const a={x,y};
     for(const b of [{x:x+1,y},{x,y:y+1}]){
       if(!g.inside(b))continue;
       g.exchange(a,b);
       assert.equal(g.hasMatchAt(a),g.matchesAt(a).length>0);
       assert.equal(g.hasMatchAt(b),g.matchesAt(b).length>0);
       assert.equal(g.hasMatchAt(a)||g.hasMatchAt(b),g.matches([a,b]).length>0);
       g.exchange(a,b);checked++;
     }
   }
   assert.deepEqual(g.findPossibleSwap(),scopedPossibleSwap(g));
   for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++)assert.equal(g.board[y][x],before[y][x]);
 }
 assert.equal(checked,5952);
});
test('candidate search skips match-group construction and bounds local cell reads',()=>{
 const g=new Game({rows:16},seeded(3));
 g.loadBoard(Array.from({length:g.rows},(_,y)=>Array.from({length:g.cols},(_,x)=>(x+2*y)%5+1)));
 const before=g.board.map(row=>row.slice());
 let reads=0;
 g.board=g.board.map(row=>new Proxy(row,{get(target,key,receiver){
   if(typeof key==='string'&&/^[0-9]+$/.test(key))reads++;
   return Reflect.get(target,key,receiver);
 }}));
 assert.equal(scopedPossibleSwap(g),null);
 const oldReads=reads;reads=0;
 const matches=g.matches;
 g.matches=()=>{throw new Error('candidate search must not construct match groups')};
 try{assert.equal(g.findPossibleSwap(),null)}finally{g.matches=matches}
 const newReads=reads;
 assert.ok(newReads>0&&newReads<oldReads/2,`candidate reads ${oldReads} -> ${newReads}`);
 for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++)assert.equal(g.board[y][x],before[y][x]);
 console.log(`boolean swap-search cell reads: ${oldReads} -> ${newReads}`);
});

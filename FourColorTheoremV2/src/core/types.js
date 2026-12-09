/** @typedef {{tx:number,ty:number}} Cell */
/** @typedef {{x:number,y:number}} Point */
/** @typedef {'A'|'B'} FireGroup */
/** @typedef {{period:number,warnFrames:number,gustFrames:number,push:number,dir:1|-1,offset:number}} WindConfig */
/** @typedef {{period:number,onFrames:number,warnFrames:number,offsetB:number}} FireConfig */
/** @typedef {{id:string,name:string,nameEn:string,colorKey:'moss'|'frost'|'wheat'|'ember'|'all',mechanics:('ice'|'wind'|'fire')[],note:string,noteEn:string,wind?:Partial<WindConfig>|null,fire?:Partial<FireConfig>|null,robotSpeed?:number,rows:string[]}} LevelDef */
/** @typedef {{def:LevelDef,width:number,height:number,kind:Uint8Array,color:Uint8Array,ladderTop:Uint8Array,start:Cell,landing:Cell|null,checkpoint:Cell|null,flags:Cell[],spawns:{robots:Cell[],coins:Cell[],fires:(Cell&{group:FireGroup})[],doors:Cell[]},wind:WindConfig|null,fire:FireConfig|null}} LevelData */
/** @typedef {{left:boolean,right:boolean,up:boolean,down:boolean,action:boolean}} InputState */
/** @typedef {{frames:number,deaths:number,coins:number}} Best */
/** @typedef {{unlocked:number,banked:string[],bonusGiven:number[],best:Record<string,Best>}} Progress */
/** @typedef {{debug?:boolean,startLevel?:number,progress?:Progress,seed?:number}} GameOptions */
/** @typedef {'idle'|'walk'|'slide'|'climb'|'fall'|'doorIn'|'hidden'|'doorOut'|'dying'} Animation */
/** @typedef {Point & {prevX:number,prevY:number,vx:number,vy:number,facing:1|-1,anim:Animation,animT:number,grounded:boolean,climbing:boolean,onIce:boolean,hidden:boolean,invuln:number,walkDist:number,climbDist:number,grabBuffer:number,doorBuffer:number}} Player */
/** @typedef {Point & {id:string,prevX:number,prevY:number,w:22,h:24,dir:1|-1,minX:number,maxX:number,spawnX:number,state:'walk'|'warn',t:number}} Robot */
/** @typedef {Point & Cell & {id:string,collected:boolean,banked:boolean}} Coin */
/** @typedef {Cell & {id:string,group:FireGroup}} Fire */
/** @typedef {Cell & {id:string,occupied:boolean}} Door */
/** @typedef {{phase:'off'|'warn'|'on',t:number,progress:number}} FirePhase */
/** @typedef {{phase:'calm'|'warn'|'gust',t:number,progress:number,dir:1|-1}} WindPhase */
/** @typedef {{frames:number,deaths:number,coinsCollected:number,coinsTotal:number}} Stats */
/** @typedef {'start'|'fall'|'restart'|'select'} Entry */
/** @typedef {'playing'|'dying'|'transition'|'levelComplete'|'gameOver'|'victory'} Phase */
/** @typedef {
 * {type:'levelStart',levelIndex:number,entry:Entry} |
 * {type:'footstep',surface:'ice'|'ground'} | {type:'land',speed:number} |
 * {type:'doorEnter'|'doorExit',doorId:string} |
 * {type:'coin',id:string,x:number,y:number,count:number,total:number} |
 * {type:'allCoins',levelIndex:number} | {type:'extraLife',lives:number} |
 * ({type:'checkpoint'|'respawn'} & Point) |
 * {type:'robotTurnWarn'|'robotTurn',id:string} |
 * {type:'fireWarn'|'fireOn'|'fireOff'|'fireEnding',group:FireGroup} |
 * ({type:'death',cause:'robot'|'fire'} & Point) |
 * {type:'fall',from:number,to:number} |
 * {type:'levelComplete',levelIndex:number,stats:Stats,quick:boolean} |
 * {type:'climbStart'|'climbEnd'|'climbStep'|'windWarn'|'gust'|'windCalm'|'gustEnding'|'gameOver'|'victory'}
 * } GameEvent */
/** @typedef {{frame:number,phase:Phase,phaseT:number,hitstop:number,debug:boolean,levelIndex:number,level:LevelData,lives:number,player:Player,robots:Robot[],coins:Coin[],fires:Fire[],doors:Door[],phaseClock:number,wind:WindPhase|null,fire:{A:FirePhase|null,B:FirePhase|null}|null,checkpoints:Record<number,Point>,stats:Stats,banked:Set<string>,pending:Record<number,string[]>,bonusGiven:Set<number>,unlocked:number,best:Record<string,Best>,quickReturn:boolean,transition:{kind:'fall',from:number,to:number,t:number,dur:number}|null,events:GameEvent[],prevInput:InputState}} GameState */
export {};

/** One quiet hand for all screens: warm white, drawn numerals, plain text straight on the picture, no boxes. Amber only where something waits for the player. Owner: O5. */
export const CSS = `
#ui{--ink:#f4ecdc;--soft:#dbd3c3;--dark:#131b2b;--amber:#ffb765;--edge:clamp(18px,3.6vw,64px);--text:clamp(18px,2.45vmin,27px);
color:var(--ink);font:400 var(--text)/1.35 "Segoe UI","Helvetica Neue",Roboto,Arial,sans-serif;
text-shadow:0 0 1px #0a1020cc,0 1px 10px #0a1020b0;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#ui *{box-sizing:border-box}
#ui .sign{display:block;fill:none;stroke:currentColor;stroke-linejoin:round;overflow:visible;filter:drop-shadow(0 1px 6px #0a102099)}
#ui section{position:absolute;inset:0;padding:max(var(--edge),env(safe-area-inset-top)) max(var(--edge),env(safe-area-inset-right)) max(var(--edge),env(safe-area-inset-bottom)) max(var(--edge),env(safe-area-inset-left));
opacity:0;visibility:hidden;transition:opacity .35s,visibility 0s .35s}
#ui section.on{opacity:1;visibility:visible;transition:opacity .35s}
#ui .sheet{display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(90deg,#0a1222dc,#0a1222b4 34%,#0a122200 64%)}
#ui p{margin:0}
#ui .soft{color:var(--soft)}
#ui button,#ui a,#ui input{pointer-events:auto;font:inherit;color:inherit;text-shadow:inherit}
#ui button,#ui a{background:none;border:0;padding:0 .1em;min-height:44px;display:inline-flex;align-items:center;text-decoration:none;cursor:pointer;border-bottom:1px solid #f4ecdc55}
#ui button:hover,#ui a:hover{border-color:var(--amber);color:#fff}
#ui :focus-visible,#ui.pad :focus{outline:2px solid var(--amber);outline-offset:5px}
#ui nav{display:flex;flex-wrap:wrap;gap:.2em 1.7em}
#ui section.title{background:none;isolation:isolate}
#ui .pool{position:relative;align-self:flex-start;max-width:100%}
#ui .pool::before{content:"";position:absolute;z-index:-1;inset:0;background:var(--pool);box-shadow:0 0 var(--far) var(--far) var(--pool);--pool:#0a122280;--far:1.6em}
#ui .pool:first-child::before{inset:0 1.3em 0 -2em;--pool:#0a122278}
#ui .name{display:flex;gap:calc(10*var(--u));--u:.305vw}
#ui .name svg{height:calc(15.65*var(--u))}
#ui .place{margin-top:.8em}
#ui .place,#ui .teach b,#ui .hint span{text-wrap:balance}
#ui .teach{display:flex;align-items:center;gap:1.1em}
#ui .teach svg{width:clamp(150px,15vw,270px);flex:none;overflow:visible;filter:drop-shadow(0 1px 6px #0a102099)}
#ui .teach b{font-weight:500;display:block;font-size:1.3em;line-height:1.25}
#ui .line{fill:none;stroke:var(--ink);stroke-width:1.6;opacity:.55;stroke-dasharray:1 5;stroke-linecap:round}
#ui .ring{fill:none;stroke:var(--ink);stroke-width:2}
#ui .fill{fill:var(--amber);transform-box:fill-box;transform-origin:center;transform:scale(0)}
#ui .she{fill:var(--ink)}
#ui .title .fill{animation:press 3.2s infinite}
#ui .title .she{offset-path:path("M52 62C74 62 82 12 104 12S136 62 158 62");animation:fly 3.2s infinite linear}
@keyframes press{0%,6%{transform:scale(0)}10%,46%{transform:scale(1)}50%,100%{transform:scale(0)}}
@keyframes fly{0%,8%{offset-distance:0%;opacity:0}12%{opacity:1}84%{opacity:1}92%,100%{offset-distance:100%;opacity:0}}
#ui .play{background:radial-gradient(ellipse 48vw 38vh at 0 0,#0a1222cc,#0a122200)}
#ui .hint::before{content:"";position:absolute;z-index:-1;inset:-3.2em -5em -5em -5em;background:radial-gradient(ellipse 50% 50% at 42% 50%,#0a1222b8,#0a122200)}
#ui .play .far{height:clamp(34px,4.6vw,84px)}
#ui .row{display:flex;align-items:center;gap:.5em}
#ui .play .row{gap:.42em;margin-top:.55em;font-size:1.12em;font-variant-numeric:tabular-nums;font-weight:500}
#ui .icon{width:1.25em;height:1.25em;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linejoin:round;margin-left:.75em}
#ui .icon:first-child{margin-left:0}
#ui .say{position:relative;width:fit-content;margin-top:.5em;min-height:1.35em;font-size:1.12em;font-weight:500;transition:opacity .3s}
#ui .say::before{content:"";position:absolute;z-index:-1;inset:.3em .2em;background:#0a122296;box-shadow:0 0 1.3em 1.1em #0a122296}
#ui .say.off,#ui .hint.off{opacity:0}
#ui .help{width:9em;height:2px;margin-top:.35em;background:#f4ecdc33}
#ui .help i{display:block;height:100%;background:var(--ink);transform-origin:left}
#ui .hint{position:absolute;isolation:isolate;left:max(var(--edge),env(safe-area-inset-left));right:28%;bottom:max(calc(var(--edge)*1.1),env(safe-area-inset-bottom));display:flex;align-items:center;gap:.65em;font-size:1.4em;font-weight:500;line-height:1.25;transition:opacity .3s}
#ui .hint svg{width:1.7em;height:1.7em;flex:none;overflow:visible}
#ui .hint .fill{transition:transform .07s}
#ui .hint.down .fill{transform:scale(1)}
#ui .halt{position:absolute;top:max(calc(var(--edge) - 12px),env(safe-area-inset-top));right:max(calc(var(--edge) - 14px),env(safe-area-inset-right));width:48px;height:48px;border:0!important;justify-content:center;opacity:.8}
#ui .halt svg{width:18px;height:20px;stroke:currentColor;stroke-width:3;overflow:visible}
#ui .over .far{height:clamp(74px,13.5vw,240px);max-width:88vw}
#ui .over .far+p{margin-top:.7em;font-size:1.3em;font-weight:500}
#ui .over p{max-width:min(30em,88vw);text-wrap:pretty}
#ui .best{color:var(--amber)}
#ui .again{font-size:1.3em;font-weight:500;margin-bottom:.5em}
#ui .again i{display:inline-block;width:.62em;height:.62em;border-radius:50%;background:var(--amber);margin-right:.55em;animation:wait 1.8s infinite ease-in-out}
@keyframes wait{50%{opacity:.25}}
#ui .pause,#ui .over,#ui .shop{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
#ui .pause h2{margin:0 0 .7em;font-size:2.1em;font-weight:400;line-height:1.1}
#ui label{display:grid;grid-template-columns:6.5em min(15em,46vw);align-items:center;min-height:44px}
#ui input[type=range]{appearance:none;-webkit-appearance:none;width:100%;height:44px;background:none;margin:0;cursor:pointer}
#ui input[type=range]::-webkit-slider-runnable-track{height:2px;background:linear-gradient(90deg,var(--ink) var(--v),#f4ecdc44 var(--v))}
#ui input[type=range]::-moz-range-track{height:2px;background:linear-gradient(90deg,var(--ink) var(--v),#f4ecdc44 var(--v))}
#ui input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;margin-top:-9px;border-radius:50%;background:var(--ink)}
#ui input[type=range]::-moz-range-thumb{width:20px;height:20px;border:0;border-radius:50%;background:var(--ink)}
#ui .choice{display:grid;grid-template-columns:6.5em 1fr;align-items:center}
#ui .choice div{display:flex;flex-wrap:wrap;gap:0 1.3em}
#ui .choice button{border-color:transparent;color:var(--soft)}
#ui .choice button[aria-pressed=true]{border-color:var(--amber);color:var(--ink)}
#ui .pause nav{margin-top:1em}
#ui .pause .clean{display:block;margin-top:.2em;color:var(--soft)}
#ui .heads{display:flex;align-items:center;gap:1.1em;margin-bottom:.45em;width:min(24em,100%)}
#ui .tab{font-size:1.6em;line-height:1.1;color:var(--soft);border-color:transparent}
#ui .tab[aria-pressed=true]{color:var(--ink);border-color:var(--ink)}
#ui .purse{display:flex;align-items:center;gap:.35em;margin-left:auto;font-size:1.2em;font-weight:500;font-variant-numeric:tabular-nums}
#ui .shop .icon{width:1.05em;height:1.05em;margin:0;flex:none}
#ui .bench{width:min(24em,100%)}
#ui [hidden]{display:none!important}
#ui .item{display:flex;width:100%;min-height:max(46px,1.85em);align-items:center;justify-content:space-between;gap:1em;text-align:left;padding:0;border-bottom:1px solid #f4ecdc40}
#ui button.item{color:var(--soft)}
#ui .item[aria-pressed=true]{color:var(--ink);border-color:var(--ink);font-weight:500}
#ui .cost,#ui .extra{display:inline-flex;align-items:center;gap:.3em;font-variant-numeric:tabular-nums;flex:none}
#ui .extra{margin-left:.45em}
#ui .cost.own .icon{display:none}
#ui .bars{display:grid;grid-template-columns:5em minmax(6em,11em);align-items:center;gap:.12em 0;margin-top:.7em}
#ui .bar{position:relative;height:2px;background:#f4ecdc55}
#ui .bar i{position:absolute;left:0;right:0;top:-3px;height:8px;background:var(--ink);transform-origin:left;transition:transform .35s cubic-bezier(.3,0,.2,1)}
#ui .bar b{position:absolute;top:-8px;width:2px;height:18px;margin-left:-1px;background:var(--amber)}
#ui .says{min-height:1.9em;padding-top:.5em}
#ui .shop .choice{grid-template-columns:5em 1fr}
#ui .low{margin:.2em 0 auto}
#ui .main{min-height:max(60px,2.5em);width:min(17.2em,100%);padding:0 1.1em;justify-content:center;background:var(--amber);color:var(--dark);border:0;font-size:1.25em;font-weight:600;text-shadow:none}
#ui .main:hover{color:var(--dark);background:#ffc886}
#ui .shop nav{align-items:center}
#ui .photo.on{pointer-events:auto;touch-action:none;cursor:grab}
#ui .photo:active{cursor:grabbing}
#ui .photo .foot{position:absolute;left:0;right:0;bottom:0;padding:2.6em max(var(--edge),env(safe-area-inset-right)) max(calc(var(--edge)*.6),env(safe-area-inset-bottom)) max(var(--edge),env(safe-area-inset-left));background:linear-gradient(0deg,#0a1222e0,#0a1222a8 62%,#0a122200);display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:.2em 2.4em;transition:opacity .15s}
#ui .photo.taking .foot{opacity:0}
#ui .knobs{display:grid;grid-template-columns:repeat(2,auto);justify-content:start;gap:0 2.2em}
#ui .knobs label{display:grid;grid-template-columns:auto minmax(5em,7em) 3.6em;gap:.7em;justify-content:start}
@media (min-width:1250px) and (min-aspect-ratio:17/10){#ui .knobs{grid-template-columns:repeat(4,auto)}}
#ui .value{font-variant-numeric:tabular-nums;color:var(--soft);white-space:nowrap}
#ui .photo .go{font-weight:500;border-color:var(--amber)}
@media (orientation:portrait){#ui .knobs{grid-template-columns:min(24em,100%)}#ui .knobs label{grid-template-columns:4.6em 1fr 3.6em}#ui .pause .choice{grid-template-columns:5.6em 1fr}#ui .pause label{grid-template-columns:5.6em min(15em,50vw)}#ui .pause .choice div{gap:0 .85em}#ui .pause nav{gap:.2em 1em}#ui .low{margin:auto 0 .8em}#ui .play{background:radial-gradient(ellipse 16em 9.5em at 3.8em 2.6em,#0a1222aa,#0a1222a2 34%,#0a12227e 48%,#0a122248 64%,#0a12221c 81%,#0a122200),radial-gradient(ellipse 4.4em 4.4em at calc(100% - 2em) 2em,#0a1222a0,#0a122250 50%,#0a122200)}#ui .hint::before{inset:-2.4em -3em -4em -3em;background:radial-gradient(ellipse 50% 50% at 50% 50%,#0a1222c8,#0a1222a8 55%,#0a122200)}#ui .sheet{background:linear-gradient(180deg,#0a1222dc,#0a122264 40%,#0a122250 60%,#0a1222dc)}#ui .pause{background:linear-gradient(180deg,#0a1222dc,#0a1222c4 46%,#0a122240 62%,#0a122240)}#ui .over{background:linear-gradient(180deg,#0a1222dc,#0a1222b8 31%,#0a122250 44%,#0a122250 60%,#0a1222dc)}#ui .photo .foot{background:linear-gradient(0deg,#0a1222e0,#0a1222c4 78%,#0a122200)}#ui .shop{background:linear-gradient(180deg,#0a1222dc,#0a1222b8 38%,#0a122208 50%,#0a122208 66%,#0a1222c4 76%,#0a1222dc)}#ui .main{width:100%}#ui .shop nav{gap:.1em 1.7em}#ui .hint{right:var(--edge)}#ui .teach{flex-direction:column;align-items:flex-start;gap:.7em}#ui section.title{justify-content:flex-end;gap:1em;background:linear-gradient(0deg,#0a1222b8,#0a1222b4 35%,#0a122200 54%)}#ui .title .pool::before{display:none}#ui .name{--u:calc((100vw - 2*var(--edge))/96.5)}}
@media (orientation:landscape) and (max-aspect-ratio:3/2){#ui .sheet{background:linear-gradient(90deg,#0a1222dc,#0a1222c4 50%,#0a122200 74%)}#ui .over p{max-width:46vw}}
@media (min-aspect-ratio:2/1) and (min-height:600px){#ui .pool:first-child::before{--pool:#0a12229c}}
@media (max-height:460px){#ui .pause h2{margin-bottom:.3em}#ui .pause nav{margin-top:.3em}#ui .pause .clean{margin-top:0}#ui .over p{max-width:min(26em,50vw)}#ui .pause{background:linear-gradient(90deg,#0a1222dc,#0a1222b4 47%,#0a122200 68%)}#ui .shop{background:linear-gradient(90deg,#0a1222e4,#0a1222cc 46%,#0a122200 64%)}#ui .shop nav button:not(.main){background:#0a1222c4;padding:0 .9em;border:0}#ui .shop nav{position:absolute;right:max(var(--edge),env(safe-area-inset-right));bottom:max(var(--edge),env(safe-area-inset-bottom));flex-direction:row-reverse}#ui .main{width:auto;min-width:12em;min-height:52px}#ui .shop .says{display:none}#ui .jobs .says{display:block}#ui .item{min-height:44px}#ui .bars{margin-top:.4em;gap:0}#ui{--edge:16px;--text:17px}#ui .over .far{height:86px}#ui .hint{font-size:1.25em}}
@media (max-height:460px) and (max-width:780px){#ui .place{max-width:33vw}#ui .pause{background:linear-gradient(90deg,#0a1222dc,#0a1222c0 58%,#0a122200 82%)}#ui .shop{background:linear-gradient(90deg,#0a1222e8,#0a1222d4 48%,#0a122200 66%);padding-top:max(6px,env(safe-area-inset-top));padding-bottom:max(6px,env(safe-area-inset-bottom))}#ui .play{background:radial-gradient(ellipse 80vw 72vh at 0 0,#0a1222dc,#0a1222b8 52%,#0a122200)}#ui .photo .foot{background:linear-gradient(0deg,#0a1222e0,#0a1222c4 74%,#0a122200)}#ui .heads,#ui .bench{width:min(19em,49vw)}#ui .low .what{display:none}#ui .shop .choice{grid-template-columns:1fr}#ui .shop .choice div{gap:0 .9em;flex-wrap:nowrap;white-space:nowrap}#ui .shop nav{flex-direction:column-reverse;align-items:flex-end;gap:.5em}#ui .main{font-size:1.1em;min-width:11em;padding:0 .8em}#ui .over{background:linear-gradient(90deg,#0a1222dc,#0a1222c0 48%,#0a122200 78%)}#ui .over .far{height:62px}#ui .over p{max-width:56vw}#ui .over .again{max-width:none}}
@media (orientation:portrait) and (max-height:720px){#ui .title .teach svg{display:none}#ui .place{font-size:16px}#ui .low .what{display:none}#ui .pause{background:linear-gradient(180deg,#0a1222dc,#0a1222c8 64%,#0a122240 78%)}#ui .over{background:linear-gradient(180deg,#0a1222dc,#0a1222bc 45%,#0a122258 56%,#0a122258 62%,#0a1222dc)}#ui .shop{background:linear-gradient(180deg,#0a1222dc,#0a1222c8 48%,#0a122218 56%,#0a122218 66%,#0a1222cc 73%,#0a1222dc)}#ui .shop .choice{grid-template-columns:1fr}#ui .shop .choice div{gap:0 .8em;flex-wrap:nowrap;white-space:nowrap}#ui .shop nav{flex-wrap:nowrap;flex-direction:row-reverse;gap:.9em}#ui .main{flex:1;width:auto;font-size:1.05em;padding:0 .4em}}
@media (prefers-reduced-motion:reduce){#ui *{animation:none!important;transition:none!important}#ui .title .fill{transform:scale(1)}#ui .title .she{offset-distance:50%}}
`;

import fs from 'node:fs';
import sharp from 'sharp';
const width=1920,height=1080;
// Isolate the two actual SVG words, their spacing and the UI's shadow.
// The same page continues the flight with its ordinary game clock.
export async function titleLayer(page,file){
  const style=await page.addStyleTag({content:`
    html,body {background:transparent!important}
    body > :not(#ui), #ui > :not(.title),
    #ui .title > :not(:first-child), #ui .title .pool > :not(.name) {display:none!important}
    #ui .title .pool::before {display:none!important}
    #ui,#ui .title {opacity:1!important;visibility:visible!important;transition:none!important}
    #ui {display:block!important}
    #ui .title {display:flex!important}
  `});
  try{
    const words=await page.locator('#ui .title .name svg').evaluateAll(elements=>elements.map(w=>{
      const {width,height,x,y}=w.getBoundingClientRect();
      return {word:w.getAttribute('aria-label'),width,height,x,y};
    }));
    if(words.map(w=>w.word).join(' ').toUpperCase()!=='BLUE HOUR'||words.some(w=>w.width<50||w.height<30))
      throw Error('Missing native title '+JSON.stringify(words));
    const png=await page.screenshot({omitBackground:true,animations:'disabled',type:'png'});
    const raw=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    if(raw.info.width!==width||raw.info.height!==height||raw.data.at(-1)!==0||!raw.data.some((v,i)=>i%4===3&&v>250))
      throw Error('Expected a transparent native wordmark');
    fs.writeFileSync(file,png);
    return words;
  }finally{await style.evaluate(s=>s.remove());}
}

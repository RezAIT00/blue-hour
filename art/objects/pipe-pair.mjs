// Visual comparison only, no use as texture or in the generator.
import sharp from 'sharp';
const dir = 'out/S2/' + process.argv[2];
const w=1152,h=768;
const reference=await sharp('out/S2/ref/fidi.jpg').rotate().resize(2700).extract({
  left:779,top:504,width:w,height:h,
}).png().toBuffer();
await sharp({create:{width:w*2,height:h,channels:3,background:'#181818'}})
  .composite([{input:reference,left:0,top:0},{input:dir+'-ref/pipeRef.png',left:w,top:0}])
  .png().toFile(dir+'/pipe-pair.png');

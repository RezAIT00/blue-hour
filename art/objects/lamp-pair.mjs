// Crops of the licensed comparison photo and our shot. Neither ships.
import sharp from 'sharp';
const folder = 'out/S2/' + process.argv[2];
const rect = { left:416, top:333, width:466, height:1632 };
const paths = ['out/critic/ref/r46.jpg',folder+'-ref/lampRef.png'];
const images = await Promise.all(paths.map(p => sharp(p).extract(rect).png().toBuffer()));
await sharp({ create: { width:932, height:1632, channels:3, background:'#222' } })
  .composite(images.map((input,i)=>({input, left:466*i, top:0}))).png().toFile(folder+'/lamp-pair.png');

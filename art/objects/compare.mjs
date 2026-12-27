// Only for evaluating local pictures. The left image is never an input to any bake.
import sharp from 'sharp';
const name = process.argv[2];
await sharp({ create: { width:1920, height:1280, channels:3, background:'#222' } })
  .composite([{ input:'out/S2/ref/w56.jpg', left:0, top:0 },
              { input:'out/S2/'+name+'-ref/hydrantRef.png', left:960, top:0 }])
  .png().toFile('out/S2/'+name+'/pair.png');

// Groups belong to a particular trade or doorway. Units are metres up
// the block, then distance from the centre line and turn from the street.
// Leave the middle strip of pavement open between the two lines of use.
export function routes(put,entry) {
  const canal='canalGrand',broome='broomeSpring';
  const row=(block,side,list)=>{
    for(const [at,name,offset=4.74,turn=0] of list)put(name,offset*side,at,turn,block);
  };
  // At Canal the first shop has not taken in its fruit yet. The next
  // porter has parked his wheels back to the step to keep the way clear.
  row(canal,1,[
    [3.655,'litter',4.673,.54],[4.38,'sacks',4.715,-.41],
    [9.171,'empties',6.826,.13],[9.997,'oranges',6.578,-.21],[10.664,'oranges',6.766,.14],
    [12.621,'board',4.885,1.818],[18.236,'planter',6.749,1.13],
    [22.667,'parking',4.561,.348],[23.931,'bicycle',4.793,.04],
    [32.624,'dairy',4.578,-.01],[33.326,'cardboard',4.873,-.227],[34.524,'trolley',4.747,3.392],
    [37.302,'litter',4.64,.27],[42.913,'tree',5.114,.049],
    [51.119,'parkingShort',4.61,1.308],[52.436,'bicycleBlue',4.794,.06],
    [54.371,'cone',4.451,.132],[54.912,'cone',4.603,.027],
  ]);
  entry(canal,1,12.133,'handles');
  entry(canal,1,36.39,'handles');
  row(canal,-1,[
    [3.694,'postbox',4.805,-.061],[4.497,'newsbox',4.685,-.286],[5.225,'evening',4.624,-.53],
    [14.978,'board',6.642,-.956],[19.619,'planter',6.911,.676],
    [22.779,'tree',5.114,.147],[29.476,'bicycle',4.653,.077],
    [30.755,'parking',4.53,-1.512],[36.724,'litter',4.721,1.71],
    [37.605,'sacks',4.755,-.783],[38.706,'sacks',4.718,2.44],
    [44.476,'serviceBox',7.59],[49.757,'newsbox',4.719,-.336],
    [51.407,'bicycleBlue',4.731,.083],[56.51,'trolley',4.739,.65],[57.247,'empties',4.771,-1.82],
  ]);
  entry(canal,-1,16.813,'handles');
  entry(canal,-1,41.288,'handles');

  // Broome, books beside flowers. At mid-block a double rack stands where
  // the two buildings meet. Leave a clear way to the wide steps of 72–76.
  row(broome,1,[
    [2.909,'parking',4.618,.149],[5.139,'tree',5.114,.063],
    [10.941,'board',6.638,1.986],[14.918,'planter',6.787,.638],
    [19.33,'bicycleBlue',4.69,-.024],[21.478,'bicycle',4.614,.061],
    [25.336,'dairy',6.918,-.368],[26.148,'oranges',6.927,.26],[26.849,'empties',6.576,-.122],
    [29.223,'board',4.729,1.27],[32.763,'newsbox',4.637,.252],[33.45,'litter',4.639,-.468],
    [43.775,'trolley',6.856,-.183],
    [50.552,'cone',4.503,.365],[51.586,'sacks',4.75,.054],[52.913,'cardboard',4.933,-.132],
    [53.872,'dairy',4.551,.383],[55.739,'cone',4.578,-.369],[60.527,'planter',6.713,2],
    [68.166,'tree',5.114,-.048],[73.914,'postbox',4.71,.039],[74.842,'parking',4.515,1.683],
    [79.927,'planter',6.725,.137],[80.983,'litter',4.762,2.985],[84.57,'newsbox',4.685,.342],
    [87.791,'bicycleBlue',4.624,.09],[89.846,'bicycle',4.652,-.118],
    [91.77,'board',6.772,.817],[94.846,'planter',6.825,-1.47],
    [99.415,'trolley',4.733,-.253],[100.17,'dairy',4.786,-.34],
    [110.603,'litter',4.633,-.346],[111.416,'cardboard',4.724,.092],[112.444,'empties',4.675,.166],
    [118.912,'parkingShort',4.613,.592],[124.943,'tree',5.114,-.015],
    [131.64,'serviceBox',7.588],[137.128,'litter',4.623,-.97],[138.107,'sacks',4.821,-.309],
    [142.162,'bicycleBlue',4.756,-.067],
  ]);
  for(const at of [13.92,37.323,85.948,101.24,128.638])entry(broome,1,at,'handles');
  for(const at of [4.74,32.417,57.028,94.892])entry(broome,1,at,'sill');
  // West pavement. Trucks and cases under the loading platforms. There
  // is only one food cart on Greene. Spring has the stand for late papers.
  row(broome,-1,[
    [2.602,'cone',4.513,-.118],[3.372,'trolley',4.82,-1.28],[4.815,'cone',4.772,.303],
    [8.694,'planter',6.859,-2.44],[11.329,'dairy',6.728,.12],[17.29,'bicycle',4.657,-.056],
    [18.666,'parking',4.55,-.211],[21.481,'planter',6.681,1.648],[23.22,'board',6.841,-1.316],
    [26.523,'evening',4.627,.378],[27.29,'postbox',4.739,-.014],[30.383,'serviceBox',7.575],
    [35.778,'litter',4.642,1.81],[36.546,'sacks',4.854,.33],[37.415,'sacks',4.681,3.785],
    [43.912,'bicycleBlue',4.713,-.047],[45.675,'newsbox',4.842,-.112],
    [48.851,'dairy',4.657,.034],[49.676,'empties',4.841,.174],[56.488,'tree',5.114,.082],
    [63.962,'bicycle',4.782,.041],
    [70.645,'trolley',4.738,2.638],[71.42,'cardboard',4.719,-.086],[72.293,'dairy',4.584,-.376],
    [79.43,'planter',6.607,-.07],[80.571,'oranges',6.766,-.17],
    [81.518,'empties',6.812,-.11],[83.106,'board',6.641,-1.418],[86.566,'litter',4.721,-2.161],
    [94.412,'postbox',4.711,-.242],[95.28,'evening',4.643,-.042],[98.697,'bicycleBlue',4.714,.016],
    [102.488,'parkingShort',4.547,-1.227],[110.816,'tree',5.114,-.046],
    [116.60,'vaultWest',6.647,-Math.PI/2],[117.363,'vaultWest',6.647,-Math.PI/2],[120.11,'planter',6.818,.831],
    [123.286,'board',6.713,-1.827],[129.862,'cardboard',4.785,.128],
    [130.998,'sacks',4.813,.42],[133.747,'litter',4.617,1.615],
    [138.474,'newsbox',4.638,-.248],[139.116,'evening',4.659,-.178],[140.644,'bicycle',4.752,-.056],
  ]);
  for(const at of [7.875,40.154,75.498,87.028,106.065,121.517,144.105])entry(broome,-1,at,'handles');
  for(const at of [17.145,45.071,70.652,124.268,138.125])entry(broome,-1,at,'sill');

  // Each cross street has its own run of shopfronts past the corner.
  // On the straight part the post or rack faces across that street.
  for(const [road,groups] of [
    ['grand',[
      [1,1.171,'parking',6.874,.226],[1,1.734,'litter',8.198,1.294],
      [1,1.747,'newsbox',9.353,-1.364],[1,1.79,'evening',10.074,-1.709],
      [1,1.746,'bicycleBlue',13.661,-1.491],[-1,1.587,'postbox',7.756,1.519],
      [-1,1.721,'bicycle',9.794,1.649],[-1,1.819,'parking',11.118,.501],
      [-1,1.743,'cone',14.157,.293],[-1,1.69,'cone',14.931,.915],
      [1,13.872,'planter',7.557,-.684],[1,13.493,'trolley',9.344,1.828],
      [1,13.459,'dairy',10.053,1.417],[1,13.577,'parking',12.033,2.986],
      [-1,13.791,'litter',7.691,-1.233],[-1,13.578,'sacks',8.599,-1.357],
      [-1,13.506,'evening',11.317,-1.676],[-1,13.482,'postbox',12.147,-1.523],
    ]],['spring',[
      [-1,1.612,'planter',7.799,.467],[-1,2.371,'litter',8.994,1.562],
      [-1,2.314,'sacks',9.826,1.774],[-1,2.467,'parking',11.575,.102],
      [-1,2.485,'bicycleBlue',13.644,1.458],
      [1,2.403,'postbox',7.872,-1.624],[1,2.358,'parking',8.699,.215],
      [1,2.489,'cone',10.15,-.533],[1,2.591,'trolley',11.213,-1.528],
      [1,2.384,'cardboard',12.249,-1.537],[1,2.617,'cone',13.307,.213],
      [1,13.767,'litter',7.645,.458],[1,12.917,'sacks',8.495,.543],
      // One morning paper on Spring beside the empties from the shop.
      [1,12.948,'empties',10.79,1.612],[1,12.95,'newsbox',11.68,1.755],
      [-1,12.871,'postbox',8.789,-1.483],[-1,13.153,'parking',10.437,.412],
      [-1,12.811,'bicycle',12.751,-1.623],
    ]],
  ])for(const [side,at,what,x,turn] of groups)put(what,side*x,at,turn,road);

  for(const [block,side,spots] of [
    [canal,-1,[6.7,13.3,21.48,23.44,29.212,34.77,37.175,42.615,52.17,56.44]],
    [canal,1,[2.8,9,11.3,18.17,23.43,32.98,39.52,41.22,44.51,51.33]],
    [broome,-1,[3.78,9.1,18.05,23.35,25.15,32.17,37.498,44.702,54.3,57.11,59.415,65.54,72.418,79.916,84.15,88.66,95.33,102.38,107.85,109.66,111.482,116.3,121.44,130.111,137.554,140.524]],
    [broome,1,[4.243,6.11,11.724,16.885,24.485,29.589,33.0,38.44,42.65,52.479,59.73,62.166,66.41,68.354,72.119,81.29,88.107,95.242,98.888,106.721,114.65,122.9,125.315,129.328,138.252,142.318]],
  ]){
    for(const [i,at] of spots.entries())put(i%6===2?'gutter':'leaves',side*4.049,at,0,block);
  }
}

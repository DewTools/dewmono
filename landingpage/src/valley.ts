// The same 288 × 104 pixel grid is used for both themes.
type Point = [number, number];
const blinkDuration = 180, strikeDuration = 540;

export function valley(canvas: HTMLCanvasElement, night: boolean) {
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  let seed = 92;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ink = "#09090f", lime = "#b8ee36", flash = "#efffb0", white = "#fffff2";
  const cloud = night ? "#37334e" : "#cdd7de";
  const snow = night ? "#ddd7ff" : "#ffffff";
  const far = night ? "#504a72" : "#bdcbd5";
  const mist = night ? "#7f73a2" : "#a6b6c8";
  const peak = night ? "#5d5987" : "#8596b2";
  const shade = night ? "#383450" : "#525d7f";
  const crag = night ? "#28263e" : "#36445c";
  const pines = night ? "#4c6b53" : "#639357";
  const fir = night ? "#254538" : "#2f6045";
  const deep = night ? "#17242b" : "#1a3532";
  const black = night ? "#0d101b" : "#0e1a20";
  const water = night ? "#438748" : "#93cd42";

  // Paint the detailed scenery only once per theme. The bolts sit between
  // the two layers so the hat and the can always hide the right pixels.
  function takeLayer() {
    const layer = canvas.cloneNode() as HTMLCanvasElement;
    layer.getContext("2d")!.drawImage(canvas, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return layer;
  }

  function rect(x: number, y: number, width: number, height: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(width), Math.ceil(height));
  }
  const dot = (x: number, y: number, color: string) => rect(x, y, 1, 1, color);

  // Straight strokes and scanline fills, with no antialiasing between pixels.
  function line(color: string, ...points: number[]) {
    for (let i = 2; i < points.length; i += 2) {
      const x = points[i-2], y = points[i-1];
      const dx = points[i] - x, dy = points[i+1] - y;
      const n = Math.max(1, Math.abs(dx), Math.abs(dy));
      for (let j = 0; j <= n; j++) dot(Math.round(x + dx*j/n), Math.round(y + dy*j/n), color);
    }
  }
  function fill(color: string, ...points: number[]) {
    const ys = points.filter((_, i) => i % 2);
    const bottom = Math.max(...ys);
    for (let y = Math.min(...ys); y < bottom; y++) {
      const edges: number[] = [];
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const x0 = points[j], y0 = points[j+1], x1 = points[i], y1 = points[i+1];
        if ((y0 > y) !== (y1 > y)) edges.push(Math.round(x0 + (y-y0)*(x1-x0)/(y1-y0)));
      }
      edges.sort((a,b) => a - b);
      for (let i = 0; i < edges.length; i += 2) rect(edges[i], y, edges[i+1]-edges[i]+1, 1, color);
    }
    line(color, ...points, points[0], points[1]);
  }
  function ridge(points: Point[], color: string, roughness = 1) {
    const heights: number[] = [];
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1],
        [x1, y1] = points[i];
      for (let x = x0; x < x1; x++) {
        const y = Math.round(y0 + ((x - x0) * (y1 - y0)) / (x1 - x0) + roughness * (rand() - 0.5));
        heights[x] = y;
        rect(x, y, 1, h - y, color);
      }
    }
    return heights;
  }
  function pine(x: number, y: number, height: number, color: string, light?: string) {
    rect(x, y - height, 1, height, color);
    const breadth = height * 0.18;
    for (let j = 2; j < height * 0.91; j++) {
      const r = Math.floor(
        breadth * (j / height) * (0.66 + ((j % Math.ceil(height * 0.19)) / height) * 2) + rand() * 0.65,
      );
      rect(x - r, y - height + j, r * 2 + 1, 1, color);
      if (light && r && rand() > 0.37) rect(x - r, y - height + j, Math.ceil(r * rand() * 0.75), 1, light);
      if (r > 1) dot(x + r, y - height + j + 1, color);
    }
  }

  // A striped acid sun, then the snowfields and shaded rock faces of the pass.
  if (night) {
    for (let i = 0; i < 80; i++) dot(49 + rand() * 239, 5 + rand() * 55, i % 4 ? peak : snow);
    seed = 92; // Changing themes keeps every tree and reflection in place.
  }
  for (let y = -17; y <= 17; y++) {
    if (y === 3 || y === 8 || y === 13 || y === 14) continue;
    const r = Math.floor(Math.sqrt(17.4 ** 2 - y * y));
    rect(83 - r, 41 + y, r * 2 + 1, 1, y < 0 ? lime : "#91d625");
  }
  for (const [x,y,length] of [[36,61,24],[48,41,26],[86,32,14],[116,17,26],[238,19,32],[257,35,27]]) {
    rect(x, y, length, 1, cloud);
    rect(x + 6, y - 2, length * 0.6, 2, cloud);
    rect(x + 9, y - 3, length * 0.26, 1, cloud);
    rect(x - 5, y + 2, length * 0.5, 1, cloud);
    rect(x + length + 2, y, 4, 1, cloud);
  }
  for (const [x,y,s] of [[55,30,3],[64,25,2],[49,23,1]]) {
    line(night ? mist : crag, x-s,y, x,y+2, x+s,y);
  }
  ridge([[18,103],[45,74],[53,73],[71,57],[77,59],[94,43],[107,53],[144,49],
    [159,36],[178,54],[246,38],[261,44],[277,28],[288,38]], far, 2);
  ridge([[32,99],[58,79],[74,64],[91,60],[111,39],[116,39],[130,24],[145,43],
    [150,41],[167,59],[185,51],[246,54],[260,44],[268,47],[283,36],[288,41]], peak, 1.4);
  fill(shade, 130,24, 145,43, 150,41, 167,59, 173,56, 187,70, 96,77, 114,60, 110,59, 124,43);
  fill(crag, 131,36, 136,50, 133,48, 143,63, 139,61, 146,72, 116,75, 121,65, 123,53, 126,57);
  fill(peak, 129,38, 129,49, 126,47, 122,53);
  fill(crag, 150,42, 165,58, 158,54, 166,66, 161,64);
  fill(mist, 128,29, 122,44, 104,63, 112,51, 101,56, 118,42);
  fill(snow, 130,24, 127,37, 124,35, 115,47, 116,42, 109,46, 99,50, 111,39, 116,39);
  fill(snow, 110,45, 93,57, 98,50, 84,62, 94,51, 101,48);
  fill(mist, 130,24, 145,43, 139,40, 141,46, 133,36, 132,41);
  line(mist, 128,26, 116,39, 111,39, 106,44);
  line(snow, 129,25, 117,40, 112,40, 106,45);
  fill(snow, 150,41, 145,52, 144,48, 141,50, 146,43);
  for (const [x,y,length] of [[126,40,7],[120,44,10],[115,53,7],[105,51,6],[91,59,6],[153,49,6],[138,49,4]]) {
    line(x < 130 ? snow : mist, x,y, x+(x < 130 ? -1 : 1)*length,y+length+2);
  }
  const woods = ridge([[27,105],[54,79],[66,76],[94,71],[115,68],[138,61],[160,67],
    [181,63],[248,72],[268,60],[288,49]], pines);
  woods.forEach((y,x) => {
    if (rand() > 0.26) pine(x, y + 3, 4 + rand() * 6, pines);
  });
  const forest = ridge([[28,105],[59,80],[88,83],[108,76],[135,74],[162,61],
    [179,66],[266,75],[288,64]], fir);
  forest.forEach((y,x) => {
    if (rand() > 0.4) pine(x, y + 3, 5 + rand() * 10, fir);
  });
  for (const [x,y,size] of [[85,81,12],[98,81,10],[112,81,16],[118,81,12],[124,81,15],[130,81,22]]) {
    pine(x,y,size,fir,pines);
  }
  // Broken reflections across the lake.
  for (let j = 0; j < 23; j++) {
    rect(60, 81 + j, 125, 1, water);
    for (let i = 0; i < 10; i++) {
      rect(62+rand()*108, 81+j, 1+rand()*12, 1, [pines, fir, water, lime][i%4]);
    }
    rect(82 + j * 1.4 + rand() * 10, 81+j, rand()*12, 1, j % 3 ? flash : white);
  }
  const bank = ridge([[126,104],[128,101],[135,99],[136,94],[142,93],[145,87],
    [150,83],[170,78],[193,72],[246,81],[288,69]], deep);
  for (let x = 145; x < w; x += 2) pine(x, bank[x]+2, 8+rand()*14, deep, fir);
  fill(deep, 126,96, 130,93, 141,89, 143,96);
  fill(fir, 126,96, 130,93, 139,91);
  line(pines, 129,94, 135,92, 139,92);
  const near = ridge([[0,104],[22,99],[39,93],[56,84],[77,85],[84,91],[94,93],[96,98],[110,104]], deep);
  for (let x = 20; x < 97; x += 2) pine(x, near[x]+3, 3+rand()*10, deep);
  for (const [x,y,size] of [[29,99,15],[38,97,29],[46,94,22],[55,94,37],[63,93,26],
    [71,94,15],[77,91,21],[88,96,10],[136,94,24],[143,94,35],[261,88,40],[271,86,32],[283,85,56]]) {
    pine(x,y,size,black,fir);
  }
  for (let i = 0; i < 124; i++) {
    const x = Math.floor(rand()*96);
    rect(x, near[x]+2+rand()*16, 1+rand()*5, 1, rand() > 0.27 ? black : pines);
  }
  for (let i = 0; i < 16; i++) {
    const x = Math.floor(52+rand()*42);
    rect(x, near[x]+3+rand()*8, 1+rand()*3, 1, i % 3 ? pines : water);
  }
  ridge([[244,104],[255,95],[273,87],[288,75]],black);
  pine(280,97,42,black,deep);
  pine(287,89,61,black,deep);

  // Forks of green lightning behind the can, with violet reflected on the far side.
  const violet = "#bb81ff", grape = "#7645a9";
  const forks = [
    [166,69, 175,50, 165,51, 175,30, 164,32, 186,6],
    [168,49, 159,39, 153,39, 146,29],
    [174,51, 186,50, 196,42],
    [244,83, 265,53, 255,54, 277,19],
  ];
  const offset = (points: number[], dx: number) => points.map((n,i) => i % 2 ? n : n+dx);
  for (const points of forks) {
    line(night ? "#719735" : "#8cc530", ...offset(points,-1));
    line(lime, ...offset(points,1));
    line(night ? flash : lime, ...points);
  }
  line(lime, 174,20, 167,19, 167,15, 159,11);
  line(lime, 267,36, 276,31, 277,25, 284,17);
  line(night ? violet : grape, 251,80, 275,63, 269,62, 287,48);
  for (const [x,y,s] of [[109,22,1],[157,18,2],[263,15,2],[182,58,1],[148,51,1],[273,76,1]]) {
    rect(x-s, y, 2*s+1, 1, night ? lime : shade);
    rect(x, y-s, 1, 2*s+1, night ? lime : shade);
  }

  const landscape = takeLayer();

  // The cut of the hood leaves a dark keyline around the jaw.
  const charcoal = "#252432", graphite = "#393948", steel = "#58526b";
  const red = "#c42138", scarlet = "#ff4350", wine = "#731932";
  const bone = "#efefdb", silver = "#b4aec2", shadow = "#766888";
  const moss = "#6b9b42", glow = "#71ff38";
  fill(ink, 156,104, 170,88, 182,81, 181,74, 185,65, 191,61, 202,58, 232,57,
    244,62, 250,70, 251,78, 264,84, 270,92, 275,104);
  fill(charcoal, 161,104, 173,89, 182,85, 188,84, 207,95, 217,94, 247,80,
    261,85, 267,92, 271,104);
  fill(graphite, 164,104, 173,90, 184,85, 197,96, 182,90, 177,91, 187,100, 175,94);
  fill(graphite, 221,98, 251,81, 260,86, 265,93, 251,87, 255,91, 248,88, 238,96, 238,92);
  fill(ink, 252,104, 257,90, 257,98, 262,100, 255,100);
  fill(steel, 246,83, 252,82, 260,86, 264,91, 255,86);
  line(violet, 248,80, 262,86, 267,93, 271,103);
  line(grape, 262,90, 268,103);
  line(lime, 158,104, 171,88, 183,82);
  line(moss, 171,92, 178,86, 186,85, 193,92);
  fill(ink, 184,78, 202,83, 218,78, 230,72, 245,78, 214,98, 203,96);
  fill(steel, 202,74, 220,70, 217,80, 210,87, 207,85);
  for (let i = 0; i < 3; i++) {
    line(ink, 202+i*2,76+i*4, 209,77+i*4, 220-i,74+i*4);
    line(bone, 203+i*2,77+i*4, 209,78+i*4, 214,77+i*4);
  }
  fill(graphite, 200,61, 187,66, 183,76, 185,82, 205,94, 193,80);
  fill(charcoal, 192,65, 187,76, 202,90, 193,85, 191,82, 186,80, 185,75);
  line(lime, 184,81, 182,75, 186,66, 193,62);
  line(moss, 186,75, 189,68, 194,65);
  line(steel, 186,80, 190,84, 201,91);
  fill(graphite, 230,60, 242,64, 248,72, 247,79, 231,89, 212,95, 224,85, 237,76, 238,69);
  fill(charcoal, 238,65, 245,73, 241,77, 228,85, 222,86, 238,74);
  fill(steel, 243,76, 245,74, 243,79, 222,90, 234,82);
  line(violet, 235,60, 244,65, 249,73, 248,78);
  line(grape, 238,64, 244,71, 244,74);
  line(ink, 213,94, 230,83, 236,76);
  line(violet, 223,91, 243,81);
  for (const [x,y] of [[199,92],[220,93]]) {
    rect(x-1,y-1,4,4,steel);
    rect(x,y,2,12,ink);
    rect(x,y,1,1,silver);
  }
  // The wireframe cube stitched to the chest.
  line(silver, 236,92, 242,89, 248,92, 248,98, 242,101, 236,98, 236,92, 242,95, 248,92);
  line(bone, 242,95, 242,101);
  line(steel, 239,91, 245,94, 245,99);

  // Three-quarter skull. The bridge, cheekbones and teeth catch the light from the can.
  fill(ink, 186,34, 236,28, 235,47, 231,55, 226,58, 223,66, 213,75, 204,79,
    196,79, 191,75, 190,69, 191,63, 188,60, 186,55, 187,51, 185,44);
  fill(shadow, 191,36, 233,34, 232,46, 229,52, 224,54, 220,58, 223,50, 213,49,
    215,54, 210,61, 190,60, 188,55);
  fill(silver, 190,38, 228,34, 225,41, 222,44, 225,48, 221,52, 216,53, 211,58, 191,61, 188,56);
  fill(bone, 188,41, 201,43, 214,38, 219,46, 220,50, 215,50, 211,54, 210,59,
    204,61, 194,62, 192,58, 188,57);
  fill(white, 188,55, 195,51, 198,45, 202,47, 203,53, 211,56, 205,56, 208,59,
    201,58, 197,61, 194,56);
  fill(shadow, 220,37, 231,36, 230,46, 225,50, 226,45);
  line(violet, 233,38, 232,45, 229,51, 225,54);
  line(shadow, 203,52, 209,55, 215,54, 218,51);
  line(white, 211,54, 216,52, 220,52);
  line(moss, 187,43, 189,50, 187,55, 189,58, 193,59);
  line(flash, 188,53, 188,56, 193,58);

  fill(ink, 189,44, 191,42, 198,46, 196,50, 193,52, 190,51, 189,48);
  fill(ink, 202,45, 213,39, 217,41, 218,46, 216,50, 212,52, 206,51, 203,49);
  line(shadow, 190,41, 198,45, 201,44, 211,39);
  line(silver, 204,51, 211,53, 216,51);
  line(white, 202,44, 210,40);
  const eyes = [[193,47],[210,46]];
  for (const [x,y] of eyes) {
    fill("#0b4a1d", x-4,y, x,y-3, x+4,y, x,y+3);
    rect(x-2,y-1,5,3,"#2ab822");
    rect(x-1,y-2,3,5,glow);
    rect(x-1,y-1,3,3,lime);
    rect(x-1,y-1,2,2,white);
  }
  fill(ink, 196,54, 199,50, 200,50, 203,55, 202,57, 200,57, 199,55, 197,57, 196,56);
  line(shadow, 201,51, 204,55, 204,57);

  // The grin rises into the shadow on the right cheek.
  fill(ink, 192,60, 197,62, 205,61, 212,58, 216,55, 223,54, 221,65, 212,73, 201,76, 192,72);
  fill(silver, 192,66, 196,71, 204,71, 214,66, 218,62, 222,57, 220,65,
    212,73, 203,77, 196,76, 192,73);
  fill(bone, 193,69, 198,71, 206,70, 216,65, 210,72, 204,74, 199,76, 194,74);
  fill(white, 194,71, 201,72, 206,71, 201,74, 196,74);
  line(violet, 213,72, 221,65, 223,59);
  line(lime, 191,66, 192,73, 196,77, 201,77);
  for (const [x,y] of [[193,63],[196,64],[199,64],[202,64],[205,63],[208,62],[211,61],[214,59]]) {
    const tooth = x > 211 ? silver : white;
    rect(x,y-3,2,3,tooth);
    rect(x,y+1,2,3,x > 208 ? silver : bone);
    dot(x,y+3,shadow);
  }

  // Pinched crown, crimson studded band and the curled silhouette of the brim.
  const hide = "#6e443d", leather = "#a26748", tan = "#d3945b", umber = "#402631";
  fill(ink, 187,34, 191,14, 194,8, 198,6, 207,8, 214,5, 223,6, 232,10, 236,14,
    239,28, 246,39, 193,41);
  fill(hide, 190,32, 193,15, 196,9, 199,8, 208,11, 216,7, 222,8, 232,12, 234,15, 237,30);
  fill(leather, 192,30, 196,12, 201,12, 207,13, 214,9, 211,17, 218,23, 209,22, 210,25);
  fill(tan, 193,26, 196,14, 200,12, 197,17, 196,23);
  fill(umber, 217,9, 230,13, 233,16, 236,29, 216,27, 226,22, 221,21, 215,16);
  fill(ink, 217,10, 226,14, 230,18, 225,20, 220,18, 216,14);
  line(hide, 215,12, 217,17, 223,20);
  line(tan, 198,9, 206,12, 215,8, 222,9);
  line(lime, 190,28, 194,12, 197,8, 200,8);
  line(violet, 221,7, 231,11, 235,15, 237,25);
  fill(ink, 189,28, 204,26, 224,25, 238,24, 240,32, 189,37);
  fill(wine, 190,30, 211,27, 237,26, 237,29, 190,35);
  fill(red, 191,30, 211,28, 225,27, 217,31, 191,34);
  line(scarlet, 194,30, 211,28);
  for (const x of [195,203,211,219,227]) {
    const y = 31 - Math.floor((x-193)/10);
    rect(x,y,2,2,ink);
    dot(x,y,silver);
  }

  fill(ink, 184,30, 190,34, 211,32, 227,28, 243,22, 251,22, 257,25, 260,30,
    259,34, 255,38, 247,41, 237,42, 226,39, 217,39, 208,42, 191,44, 178,42,
    171,38, 168,30, 169,26, 172,24, 177,25);
  fill(umber, 171,28, 174,26, 180,29, 188,35, 213,34, 230,29, 245,24, 251,24,
    256,27, 258,31, 256,35, 250,38, 242,40, 222,36, 201,41, 184,41, 176,38, 172,34);
  fill(hide, 172,28, 177,28, 186,35, 181,35, 180,38, 175,36);
  fill(hide, 180,38, 194,34, 216,32, 240,25, 250,24, 254,27, 245,27, 249,29,
    230,32, 210,39, 198,41, 186,40);
  fill(leather, 182,38, 192,35, 210,33, 201,36, 218,33, 202,39, 190,40);
  fill(ink, 222,37, 235,32, 247,31, 253,34, 246,39, 236,40, 228,38);
  line(grape, 238,26, 249,24, 255,27, 258,31, 256,35, 248,39, 241,40);
  line(violet, 250,23, 256,26, 259,30, 258,34, 254,37);
  line(tan, 188,36, 198,34, 213,33, 226,30);
  line(moss, 171,29, 174,36, 180,40, 192,42, 208,40);
  line(lime, 169,30, 170,27, 173,25, 178,27, 185,32);
  line(flash, 183,40, 193,41, 202,40);
  line(lime, 203,40, 217,36, 236,27, 245,24);

  // A tall aluminum can tilted towards the light. The thumb curls behind it.
  fill(ink, 151,104, 151,95, 146,89, 143,72, 145,68, 153,65, 172,67, 175,63,
    178,63, 180,66, 180,71, 178,77, 181,86, 179,93, 181,104);
  fill(silver, 173,70, 177,65, 178,66, 177,73, 174,77);
  line(bone, 174,69, 177,65, 178,67);
  fill(steel, 154,90, 177,84, 175,95, 170,101, 156,101);
  fill(ink, 151,104, 150,97, 159,94, 175,94, 179,92, 184,104);
  fill(graphite, 152,98, 167,97, 178,94, 181,104, 153,104);
  line(lime, 151,97, 157,96, 167,96, 177,93);
  for (let x = 155; x <= 178; x += 4) line(charcoal, x,99-Math.floor((x-155)/7), x+2,104);

  fill(ink, 149,56, 170,51, 171,56, 174,59, 180,86, 178,92, 159,96, 155,92, 149,63, 150,60);
  fill(silver, 151,57, 169,53, 169,57, 172,59, 178,86, 176,91, 160,94, 157,91, 151,63, 152,60);
  fill("#1c4d29", 151,62, 172,58, 178,86, 158,91);
  fill("#58a724", 152,62, 170,59, 176,86, 159,90);
  fill(lime, 154,62, 167,59, 173,87, 160,90);
  fill(flash, 155,62, 157,61, 163,89, 161,89);
  line(ink, 151,59, 169,55);
  line(white, 151,57, 168,53);
  line(white, 152,61, 166,58);
  line(white, 160,93, 176,90);
  line(shadow, 160,92, 177,88);
  line(grape, 173,60, 178,85);
  line(ink, 160,54, 158,51, 163,50, 164,53);
  // A bolt in the same three spot colors as the hatband.
  fill(ink, 163,65, 173,61, 168,70, 174,68, 161,87, 164,78, 157,80);
  fill(white, 164,65, 171,63, 166,72, 172,70, 163,84, 166,76, 158,79);
  fill(red, 165,66, 169,64, 164,74, 170,72, 165,80, 167,75, 160,77);
  // Four segmented fingers, each a little shorter than the one above.
  for (let i = 3; i >= 0; i--) {
    const x = 145 + i, y = 69 + i*6, end = x + 12 - i;
    fill(ink, x-2,y+2, x+1,y-2, end-1,y-4, end+2,y-2, end+2,y+2, x+2,y+6, x-2,y+5);
    fill(shadow, x,y+2, x+1,y, end-1,y-2, end,y+1, x+2,y+4, x,y+4);
    line(lime, x-1,y+1, x+2,y-2);
    line(bone, x,y+2, x+2,y, end-1,y-2, end,y);
    line(white, x+1,y+2, x+3,y+1, end-2,y-1);
    line(ink, x+5,y, x+6,y+2);
    dot(x+1,y,flash);
  }
  line(moss, 144,70, 147,68, 154,66);
  for (const [x,y] of [[152,50],[156,46],[161,43],[172,49],[169,42]]) {
    rect(x,y,2,2,lime);
    dot(x+1,y,white);
  }
  const cowboy = takeLayer();

  function blinkEyes(age: number) {
    // Squeeze the glow to a slit, close, then open a little more slowly.
    const closed = age >= 45 && age < 115;
    for (const [x,y] of eyes) {
      fill(ink, x-4,y, x,y-3, x+4,y, x,y+3);
      rect(x-3,y+1,7,1,closed ? "#22552a" : glow);
      if (!closed) rect(x-1,y,3,2,lime);
    }
  }

  // Independent ripples brighten and recede at slightly different speeds.
  const ripples = [[102,83],[118,85],[92,87],[108,89],[124,90],[103,93],[117,95],[111,98],[120,101]];
  function shimmer(ms: number) {
    ripples.forEach(([x,y], i) => {
      const phase = ms / (520 + i * 41) + i * 2.4;
      const strength = Math.max(0, Math.sin(phase));
      ctx.globalAlpha = strength * 0.62;
      rect(x + 2 * Math.cos(phase), y, 1 + strength * 4, 1, i % 2 ? flash : white);
    });
    ctx.globalAlpha = 1;
  }

  function lightning(age: number) {
    // One brief rise and a longer fade, confined to the existing forks.
    const power = Math.min(age / 80, 1) * (1 - age / strikeDuration) ** 2;
    for (const points of forks) {
      ctx.globalAlpha = power * 0.36;
      for (const dx of [-2, 2]) line(lime, ...offset(points,dx));
      ctx.globalAlpha = power;
      line(white, ...points);
      ctx.globalAlpha = power * 0.6;
      line(flash, ...offset(points,1));
    }
    ctx.globalAlpha = 1;
  }

  function paint(ms = 0, blink = -1, strike = -1) {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(landscape, 0, 0);
    if (ms) shimmer(ms);
    if (strike >= 0) lightning(strike);
    ctx.drawImage(cowboy, 0, 0);
    if (blink >= 0) blinkEyes(blink);
  }

  paint();
  return animate(canvas, paint);
}

function animate(canvas: HTMLCanvasElement, paint: (ms?: number, blink?: number, strike?: number) => void) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let timer: number | undefined;
  let start = 0, blinkAt = 0, strikeAt = 0;

  function tick() {
    const ms = performance.now() - start;
    if (ms >= blinkAt + blinkDuration) blinkAt = ms + 4800 + Math.random() * 4100;
    if (ms >= strikeAt + strikeDuration) strikeAt = ms + 6900 + Math.random() * 4900;
    const blink = ms - blinkAt, strike = ms - strikeAt;
    paint(ms, blink, strike);
    // Let the water move slowly, waking in time for even the first blink frame.
    const delay = Math.min(160, blink < 0 ? -blink : 40, strike < 0 ? -strike : 50);
    timer = window.setTimeout(tick, Math.ceil(delay));
  }

  function sync() {
    window.clearTimeout(timer);
    if (reduced.matches || document.hidden || !visible) {
      paint();
      return;
    }
    start = performance.now();
    blinkAt = 2700 + Math.random() * 1300;
    strikeAt = 5100 + Math.random() * 1800;
    tick();
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  return () => {
    window.clearTimeout(timer);
    observer.disconnect();
    reduced.removeEventListener("change", sync);
    document.removeEventListener("visibilitychange", sync);
  };
}

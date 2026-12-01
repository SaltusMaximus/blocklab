import inventoryDefinition from './inventory.json' with {type:'json'};

export const COLORS = {red:'#e74446',yellow:'#f5c842',green:'#23a977',blue:'#258bc4'};

const surfaces = inventoryDefinition.colors;
const piece = (id,name,kind,dimensions,evidence,uncertaintyMm=1.5) => {
  const stock=Object.fromEntries(surfaces.map(c=>[c,inventoryDefinition.inventory[id][c]]));
  return {id,name,kind,quantity:Object.values(stock).reduce((a,b)=>a+b,0),dimensions,uncertaintyMm,massGrams:null,colorInventory:stock,colorEnabled:{...stock},inventoryVersion:inventoryDefinition.inventoryVersion,inventorySource:'original-user-verified-v2',colors:[...surfaces],evidence,edgeRadiusMm:0.4,edgeRadiusStatus:'assumed; visual only, sharp collision edges',measurementStatus:'preliminary photo reconstruction'};
};

export const DEFAULT_CATALOG = [
  piece('P01','Long rectangular prism','box',{x:90,y:15,z:30},['11','12','13']),
  piece('P02','Medium solid prism','box',{x:60,y:30,z:30},['1','2','3']),
  piece('P03','Medium thin prism','box',{x:60,y:15,z:30},['4','6','7']),
  piece('P04','Cube','box',{x:30,y:30,z:30},['14','15','16']),
  piece('P05','Elongated triangular prism','triangle',{x:30,y:60,z:15},['9','10']),
  piece('P06','Circular cylinder','cylinder',{x:30,y:60,z:30,radius:15},['5','8']),
  piece('P07','Semicircular prism','semicircle',{x:40,y:20,z:15,radius:20},['18','19'],2),
  piece('P08','Arch block','arch',{x:60,y:30,z:15,openingRadius:20},['23'],2),
  piece('P09','Compact triangular prism','triangle',{x:30,y:30,z:30},['20','21'])
];

const dimensionEvidence={
  P01:{x:['photo measured approximately',[90,92]],y:['photo measured approximately',[15,16]],z:['modular proportion inferred',null]},
  P02:{x:['photo measured approximately',[60,62]],y:['photo measured approximately',[30,32]],z:['photo measured approximately',[30,32]]},
  P03:{x:['photo measured approximately',[60,62]],y:['photo measured approximately',[15,16]],z:['photo measured approximately',[30,32]]},
  P04:{x:['photo measured approximately',[30,32]],y:['photo measured approximately',[30,32]],z:['cubic proportion inferred',null]},
  P05:{x:['photo measured approximately',[30,32]],y:['profile proportion inferred',null],z:['initial assumption; physical verification required',null]},
  P06:{radius:['half photo-measured approximate diameter',[15,16]],y:['photo measured approximately',[60,62]]},
  P07:{radius:['half photo-measured approximate diameter',null],z:['initial assumption; physical verification required',null]},
  P08:{x:['photo measured approximately',[60,62]],y:['estimated proportion; physical verification required',null],z:['initial assumption; physical verification required',null],openingRadius:['estimated proportion; physical verification required',null]},
  P09:{x:['photo measured approximately',[30,32]],y:['photo measured and equal-leg inferred',[30,32]],z:['initial assumption; physical verification required',null]}
};
for(const type of DEFAULT_CATALOG){
  type.dimensionEvidence=Object.fromEntries(Object.entries(dimensionEvidence[type.id]).map(([axis,[source,approximateRangeMm]])=>[axis,{source,approximateRangeMm,precision:'not caliper verified'}]));
  type.coordinateSystem={origin:'external bounding-box center',up:'Y',profile:'XY',extrusion:type.kind==='cylinder'?'Y axis':'Z axis',units:'mm'};
  type.faceAnglesDeg=type.kind==='triangle'?[90,Math.atan2(type.dimensions.y,type.dimensions.x)*180/Math.PI,Math.atan2(type.dimensions.x,type.dimensions.y)*180/Math.PI]:type.kind==='box'?[90]:null;
  type.chamferMm=null;
  type.manufacturingNotes='Edge rounding and chamfers unmeasured. Uniform density and exact planar faces assumed. Per-color quantities follow the authoritative Phase II physical inventory.';
}

export const PHOTO_EVIDENCE = [
  {photo:1,file:'15.54.37 (1)',piece:'P02',observation:'Red rectangular block; tape spans approximately 60 mm. The hidden hook and perspective prevent a precision reading.',classification:'photo measured, approximate',dimensions:'length ≈60–62 mm'},
  {photo:2,file:'15.54.37 (2)',piece:'P02',observation:'Same red rectangular block; short face spans approximately 30 mm. Tape is oblique.',classification:'photo measured, approximate',dimensions:'width ≈30–32 mm'},
  {photo:3,file:'15.54.37 (3)',piece:'P02',observation:'Red block end face is approximately square, with a tape reading near 30 mm.',classification:'photo measured, approximate',dimensions:'height ≈30–32 mm'},
  {photo:4,file:'15.54.37 (4)',piece:'P03',observation:'Green thin rectangular block; narrow side near 15–16 mm; hook obscured by thumb.',classification:'photo measured, approximate',dimensions:'thickness ≈15–16 mm'},
  {photo:5,file:'15.54.37',piece:'P06',observation:'Red cylinder axis spans approximately 60 mm. Hook visible but measurement not orthographic.',classification:'photo measured, approximate',dimensions:'axial length ≈60–62 mm'},
  {photo:6,file:'15.54.38 (1)',piece:'P03',observation:'Green thin prism length approximately 60 mm; origin obscured.',classification:'photo measured, approximate',dimensions:'length ≈60–62 mm'},
  {photo:7,file:'15.54.38 (2)',piece:'P03',observation:'Green thin prism broad face short side approximately 30 mm.',classification:'photo measured, approximate',dimensions:'width ≈30–32 mm'},
  {photo:8,file:'15.54.38',piece:'P06',observation:'Circular red cylinder face approximately 30 mm across; tape is close to diameter, center partially hidden.',classification:'photo measured, approximate',dimensions:'diameter ≈30–32 mm'},
  {photo:9,file:'15.54.40',piece:'P05',observation:'Yellow elongated right-triangle profile, approximately 1:2 short-to-long-leg ratio. No tape.',classification:'proportion inferred',dimensions:'30×60 mm legs; extrusion unmeasured'},
  {photo:10,file:'15.54.41 (1)',piece:'P05',observation:'Yellow elongated triangle short leg approximately 30 mm; long leg appears near twice this.',classification:'mixed measured/inferred',dimensions:'short leg ≈30 mm; long leg assumed60 mm'},
  {photo:11,file:'15.54.41 (2)',piece:'P01',observation:'Long thin red prism shown on edge; no scale. Confirms rectangular extrusion and rounded edges.',classification:'shape evidence',dimensions:'length unmeasured in this photo'},
  {photo:12,file:'15.54.41 (3)',piece:'P01',observation:'Long red prism narrow end dimension approximately15–16 mm. Tape alignment and hook contact uncertain.',classification:'photo measured, approximate',dimensions:'thickness ≈15–16 mm'},
  {photo:13,file:'15.54.41 (4)',piece:'P01',observation:'Long red prism tape length around90 mm; start partly hidden.',classification:'photo measured, approximate',dimensions:'length ≈90–92 mm; width inferred30 mm'},
  {photo:14,file:'15.54.41 (5)',piece:'P04',observation:'Yellow cube-like block; tape is edge-on, numerals unreadable. Proportions support a cube.',classification:'proportion inferred',dimensions:'30 mm side provisional'},
  {photo:15,file:'15.54.41 (6)',piece:'P04',observation:'Yellow square face dimension near30 mm; starting reference hidden.',classification:'photo measured, approximate',dimensions:'side ≈30–32 mm'},
  {photo:16,file:'15.54.41 (7)',piece:'P04',observation:'Another square face of yellow cube-like block dimension near30 mm.',classification:'photo measured, approximate',dimensions:'second side ≈30–32 mm'},
  {photo:17,file:'15.54.41',piece:'P02 or P03',observation:'Yellow rectangular block length approximately60 mm; this view does not establish thickness and cannot uniquely map profile.',classification:'ambiguous geometry association',dimensions:'length ≈60–62 mm'},
  {photo:18,file:'15.54.42 (1)',piece:'P07',observation:'Blue semicircular profile has a flat diameter edge and curved upper surface. No scale.',classification:'shape evidence',dimensions:'radius unmeasured in this photo'},
  {photo:19,file:'15.54.42 (2)',piece:'P07',observation:'Blue half-disc width/diameter appears approximately40 mm; depth partly hidden by hand.',classification:'photo measured, approximate',dimensions:'diameter ≈40 mm; extrusion15 mm assumed'},
  {photo:20,file:'15.54.42 (3)',piece:'P09',observation:'Green compact triangular prism; one leg approximately30 mm; hand obscures its complete shape.',classification:'photo measured, approximate',dimensions:'leg ≈30–32 mm'},
  {photo:21,file:'15.54.42 (4)',piece:'P09',observation:'Green triangle has approximately equal perpendicular legs; tape shows short face near30 mm.',classification:'mixed measured/inferred',dimensions:'right isosceles30×30 mm; extrusion30 mm assumed'},
  {photo:22,file:'15.54.42 (5)',piece:'all',observation:'Packaging lists nine shapes: long10, two medium profiles10 each, cube20, elongated triangle8, cylinder10, half-disc9, arch9, compact triangle14; total100. Four colors; per-shape color quantities unspecified.',classification:'manufacturer printed count',dimensions:'no physical dimensions printed'},
  {photo:23,file:'15.54.42',piece:'P08',observation:'Yellow arch outside width approximately60 mm; semicircular opening and two feet visible. Internal radius, height and extrusion not directly measured.',classification:'mixed measured/estimated',dimensions:'width ≈60–62 mm; height30 mm, r20 mm, depth15 mm provisional'}
];

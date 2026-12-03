/**
 * Fit world-space bounds in an orthographic camera's current view basis.
 * This function changes neither its inputs nor a camera. The caller assigns the
 * returned frustum, resets camera.zoom to 1, and updates its projection matrix.
 * Camera position, target and near/far clipping remain the caller's responsibility.
 */
export function computeOrthographicFit(boundsOrPoints,viewMatrix,{aspect=1,padding=1.15,minSpan=1,viewport=null}={}){
  if(viewport){
    const {width:pixelWidth,height:pixelHeight,insets={}}=viewport;
    if(!Number.isFinite(pixelWidth)||pixelWidth<=0||!Number.isFinite(pixelHeight)||pixelHeight<=0)throw new RangeError('Viewport dimensions must be positive and finite.');
    const edge=Object.fromEntries(['top','right','bottom','left'].map(key=>[key,insets[key]??0]));
    if(Object.values(edge).some(value=>!Number.isFinite(value)||value<0))throw new RangeError('Viewport insets must be nonnegative and finite.');
    const innerWidth=pixelWidth-edge.left-edge.right,innerHeight=pixelHeight-edge.top-edge.bottom;
    if(innerWidth<=0||innerHeight<=0)throw new RangeError('Viewport insets must leave a visible inner rectangle.');
    const inner=computeOrthographicFit(boundsOrPoints,viewMatrix,{aspect:innerWidth/innerHeight,padding,minSpan}),width=inner.width*pixelWidth/innerWidth,height=inner.height*pixelHeight/innerHeight;
    const left=inner.left-width*edge.left/pixelWidth,top=inner.top+height*edge.top/pixelHeight;
    return {...inner,left,right:left+width,top,bottom:top-height,width,height,aspect:pixelWidth/pixelHeight,safeRect:{left:edge.left,top:edge.top,right:pixelWidth-edge.right,bottom:pixelHeight-edge.bottom}};
  }
  if(!Number.isFinite(aspect)||aspect<=0)throw new RangeError('The viewport aspect must be positive and finite.');
  if(!Number.isFinite(padding)||padding<1)throw new RangeError('Fit padding must be finite and at least one.');
  if(!Number.isFinite(minSpan)||minSpan<=0)throw new RangeError('The minimum fit span must be positive and finite.');
  const matrix=Array.from(viewMatrix?.elements??viewMatrix??[]);
  if(matrix.length!==16||matrix.some(v=>!Number.isFinite(v)))throw new TypeError('A finite 4 by 4 camera view matrix is required.');
  let points;
  if(boundsOrPoints?.min&&boundsOrPoints?.max){
    const {min,max}=boundsOrPoints;
    if(['x','y','z'].some(k=>!Number.isFinite(min[k])||!Number.isFinite(max[k])||min[k]>max[k]))throw new RangeError('World bounds must be finite and nonempty.');
    points=[];for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])points.push({x,y,z});
  }else if(boundsOrPoints?.[Symbol.iterator])points=Array.from(boundsOrPoints);
  else throw new TypeError('Supply world-space Box3 bounds or an iterable of XYZ points.');
  if(!points.length)throw new RangeError('At least one world-space point is required.');
  const min={x:Infinity,y:Infinity,z:Infinity},max={x:-Infinity,y:-Infinity,z:-Infinity};
  for(const point of points){
    if(point==null)throw new TypeError('Every world-space point must contain finite X, Y and Z coordinates.');
    const x=point.x??point[0],y=point.y??point[1],z=point.z??point[2];
    if(![x,y,z].every(Number.isFinite))throw new TypeError('Every world-space point must contain finite X, Y and Z coordinates.');
    const w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];
    if(!Number.isFinite(w)||Math.abs(w)<1e-15)throw new RangeError('A world-space point cannot be transformed into the camera view.');
    const projected={x:(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/w,y:(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/w,z:(matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14])/w};
    for(const k of ['x','y','z']){if(!Number.isFinite(projected[k]))throw new RangeError('Projected bounds must remain finite.');min[k]=Math.min(min[k],projected[k]);max[k]=Math.max(max[k],projected[k]);}
  }
  const center={x:(min.x+max.x)/2,y:(min.y+max.y)/2},wantedWidth=Math.max(max.x-min.x,minSpan)*padding,wantedHeight=Math.max(max.y-min.y,minSpan)*padding;
  const height=Math.max(wantedHeight,wantedWidth/aspect),width=height*aspect;
  if(![width,height,center.x,center.y].every(Number.isFinite))throw new RangeError('The fitted orthographic frustum must remain finite.');
  return {left:center.x-width/2,right:center.x+width/2,top:center.y+height/2,bottom:center.y-height/2,zoom:1,width,height,aspect,padding,center,projectedBounds:{min,max},depthRange:{min:-max.z,max:-min.z}};
}

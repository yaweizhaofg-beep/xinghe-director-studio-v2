import * as T from '../../vendor/three/three.module.js';

// Cache static meshes in world space until the backdrop placement changes.
// Group triangle ranges so a large merged GLB is not treated as one solid box.
const cache=new WeakMap();
function indexStage(root){
  root.updateWorldMatrix(true,false);
  const prior=cache.get(root);
  if(prior?.matrix.equals(root.matrixWorld))return prior.entries;
  const entries=[];
  root.updateMatrixWorld(true);
  root.traverseVisible(node=>{
    if(!node.isMesh||!node.geometry.attributes.position)return;
    const geometry=node.geometry;
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    for(let i=0;i<(node.isInstancedMesh?node.count:1);i++){
      const matrix=node.matrixWorld.clone();
      if(node.isInstancedMesh){
        const local=new T.Matrix4();
        node.getMatrixAt(i,local);matrix.multiply(local);
      }
      entries.push({geometry,matrix,label:node.userData.name||node.name||'场景',box:geometry.boundingBox.clone().applyMatrix4(matrix)});
    }
  });
  cache.set(root,{matrix:root.matrixWorld.clone(),entries});
  return entries;
}

function chunks(entry){
  const {geometry,matrix}=entry,index=geometry.index,pos=geometry.attributes.position;
  const result=[],v=new T.Vector3(),count=index?.count??pos.count;
  for(let start=0;start<count;start+=288){
    const end=Math.min(start+288,count),box=new T.Box3();
    for(let i=start;i<end;i++)box.expandByPoint(v.fromBufferAttribute(pos,index?index.getX(i):i));
    result.push({box:box.applyMatrix4(matrix),start,end});
  }
  return result;
}

export function backdropCheck(root,groups,previous,segmentDistance){
  if(!root||!groups.length)return null;
  const range=new T.Box3();
  for(const group of [...groups,...(previous||[])])for(const c of group){
    range.expandByPoint(c.a);range.expandByPoint(c.b);
  }
  range.expandByScalar(1);
  const nearby=indexStage(root).filter(entry=>range.intersectsBox(entry.box));
  if(!nearby.length)return null;
  const tri=new T.Triangle(),point=new T.Vector3(),ray=new T.Ray(),bounds=new T.Box3();
  const vertices=[tri.a,tri.b,tri.c];
  return capsule=>{
    const {a,b,name}=capsule,r=capsule.r-.008;
    if(r<=0)return false;
    bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(r);
    ray.origin.copy(a);ray.direction.subVectors(b,a);
    const length=ray.direction.length();ray.direction.normalize();
    for(const entry of nearby){
      if(!bounds.intersectsBox(entry.box))continue;
      const {geometry,matrix}=entry,index=geometry.index,pos=geometry.attributes.position;
      entry.blocks??=chunks(entry);
      for(const block of entry.blocks){
        if(!bounds.intersectsBox(block.box))continue;
        for(let i=block.start;i+2<block.end;i+=3){
          for(let j=0;j<3;j++)vertices[j].fromBufferAttribute(pos,index?index.getX(i+j):i+j).applyMatrix4(matrix);
          if(!bounds.intersectsTriangle(tri))continue;
          // Allow sole contact with the support surface, including a small floor lip.
          if(name.endsWith('foot')&&Math.max(...vertices.map(v=>v.y))<=(capsule.frame.supportY??capsule.frame.origin.y)+.025)continue;
          if(tri.closestPointToPoint(a,point).distanceToSquared(a)<r*r||
             tri.closestPointToPoint(b,point).distanceToSquared(b)<r*r||
             (length&&ray.intersectTriangle(tri.a,tri.b,tri.c,false,point)&&point.distanceTo(a)<=length))return entry.label;
          for(let j=0;j<3;j++)if(segmentDistance(a,b,vertices[j],vertices[(j+1)%3])<r)return entry.label;
        }
      }
    }
    return false;
  };
}

// Cache walkable faces by horizontal cell. The index is replaced when the
// backdrop moves. A ray on a paving seam may miss both adjacent slabs.
const supports=new WeakMap();
export function supportHeight(root){
  if(!root)return null;
  const entries=indexStage(root);
  if(supports.has(entries))return supports.get(entries);
  const cells=new Map(),ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0));
  const hit=new T.Vector3(),normal=new T.Vector3();
  function cell(x,z){
    const key=x+','+z;
    if(cells.has(key))return cells.get(key);
    const faces=[];
    const touches=b=>b.max.x>=x&&b.min.x<=x+1&&b.max.z>=z&&b.min.z<=z+1;
    const bounds=new T.Box3();
    const tri=new T.Triangle(),vertices=[tri.a,tri.b,tri.c];
    for(const entry of entries){
      if(!touches(entry.box))continue;
      const {geometry,matrix}=entry,index=geometry.index,pos=geometry.attributes.position;
      for(const block of entry.blocks??=chunks(entry)){
        if(!touches(block.box))continue;
        for(let i=block.start;i+2<block.end;i+=3){
          for(let j=0;j<3;j++)vertices[j].fromBufferAttribute(pos,index?index.getX(i+j):i+j).applyMatrix4(matrix);
          if(touches(bounds.setFromPoints(vertices))&&tri.getNormal(normal).y>.8)faces.push(tri.clone());
        }
      }
    }
    if(cells.size>=256)cells.delete(cells.keys().next().value);
    cells.set(key,faces);
    return faces;
  }
  function sample(x,y,z,depth){
    ray.origin.set(x,y+.24,z);
    let best=-Infinity;
    for(const face of cell(Math.floor(x),Math.floor(z))){
      if(ray.intersectTriangle(face.a,face.b,face.c,false,hit)&&hit.y>=y-depth)
        best=Math.max(best,hit.y);
    }
    return Number.isFinite(best)?best:null;
  }
  function height(x,y,z,depth=.24){
    return sample(x,y,z,depth)??sample(x+.012,y,z+.012,depth)??sample(x-.012,y,z-.012,depth);
  }
  supports.set(entries,height);
  return height;
}

// Auto approaches can cross several stair treads in a single stride. Raise
// the rig before heel/toe contact, including on routes saved by earlier builds.
export function seatDuelFeet(items,root){
  if(!root)return;
  let height;
  for(const item of items){
    const v=item.visual;
    if(item.type!=='actor'||item.hidden||!v?.loaded||!Number.isFinite(v.supportY)||
      !item.routeClips?.some(c=>c.autoDuel))continue;
    const y=v.supportY;
    let lift=0;
    height??=supportHeight(root);
    v.root.updateMatrixWorld(true);
    for(const side of ['L','R']){
      const heel=new T.Vector3().setFromMatrixPosition(v.model.getObjectByName(side+'_Foot').matrixWorld);
      const toe=new T.Vector3().setFromMatrixPosition(v.model.getObjectByName(side+'_ToeBase').matrixWorld);
      const axis=toe.clone().sub(heel);axis.y=0;axis.normalize();
      const scale=(item.scale?.[1]||1)*v.height/1.75;
      if(Math.min(heel.y,toe.y)>y+.3*scale)continue;
      for(const d of [-.10,0,.09,.18,.26]){
        const x=heel.x+d*axis.x*scale,z=heel.z+d*axis.z*scale;
        const level=height(x,y,z);
        if(level==null||level-y>.18||level<=y)continue;
        const clearance=Math.max(0,Math.min(heel.y-.105*scale,toe.y-.065*scale)-y);
        lift=Math.max(lift,level-y-clearance);
      }
    }
    if(lift>0){
      v.root.position.y+=lift;
      v.supportY+=lift;
      v.root.updateMatrixWorld(true);
    }
  }
}

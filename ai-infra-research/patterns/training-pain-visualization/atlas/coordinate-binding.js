(function(root){
  'use strict';

  // Rank order is fastest axis first. The selected view supplies its own topology.
  function bind(dimensions,order){
    if(new Set(order).size!==order.length ||
       order.length!==Object.keys(dimensions).length ||
       order.some(axis=>!Number.isSafeInteger(dimensions[axis])||dimensions[axis]<1)){
      throw new RangeError('Expected one positive dimension per rank axis');
    }
    let world=1;
    const axes=order.map(axis=>{
      const size=dimensions[axis],stride=world;
      world*=size;
      if(!Number.isSafeInteger(world))throw new RangeError('Rank world exceeds safe integers');
      return {axis,size,stride};
    });
    function decode(rank){
      if(!Number.isSafeInteger(rank)||rank<0||rank>=world)throw new RangeError('Rank outside topology');
      return Object.fromEntries(axes.map(({axis,size,stride})=>[axis,Math.floor(rank/stride)%size]));
    }
    function encode(coordinate){
      return axes.reduce((rank,{axis,size,stride})=>{
        const value=coordinate[axis];
        if(!Number.isSafeInteger(value)||value<0||value>=size)throw new RangeError('Coordinate outside '+axis);
        return rank+value*stride;
      },0);
    }
    return {world,decode,encode};
  }

  const api={bind};
  root.TrainingRankCoordinates=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);

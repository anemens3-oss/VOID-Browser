module.exports=(a,b)=>{
 const parse=v=>{const m=/^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.(\d+))?$/.exec(v);if(!m)throw Error('Invalid version');return [+m[1],+m[2],+m[3],m[4]?({alpha:0,beta:1,rc:2}[m[4]]):3,+(m[5]||0)]};
 const x=parse(a),y=parse(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return Math.sign(x[i]-y[i]);return 0;
};

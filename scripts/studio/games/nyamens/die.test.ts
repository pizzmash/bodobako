import { strict as assert } from "node:assert";
import { test } from "node:test";
import { Paint } from "../../core/film/paint.js";
import { die } from "./film/die.js";
import { rollFrame } from "./film/script.js";

test("サイコロは６通りとも正面で静止し、傾きや側面のない正方形に出目だけが残る",()=>{
  const d=new Paint(), g=d.g;
  const result=(n:number,f:number)=>{
    g.clearRect(0,0,400,400);
    die(d,n,f,200,200,200);
    return g.getImageData(0,0,400,400).data;
  };
  for(let value=1;value<=6;value++) {
    const image=result(value,rollFrame);
    assert.deepEqual(image,result(value,rollFrame+30));
    const sample=(x:number,y:number)=>image.slice((y*400+x)*4,(y*400+x)*4+4);
    // 四辺の両端に近い位置をそれぞれ内外から調べる。下側は落ち影を区別する。
    for(const p of [126,200,274]){
      for(const [x,y] of [[p,105],[p,295],[105,p],[295,p]])assert(sample(x,y)[0]>220);
      for(const [x,y] of [[p,95],[p,305],[95,p],[305,p]])assert(sample(x,y)[0]<50);
    }
    let count=0;
    for(const x of [143,200,257])for(const y of [143,200,257]){
      if(sample(x,y)[1]<120)count++;
    }
    assert.equal(count,value);
  }
});

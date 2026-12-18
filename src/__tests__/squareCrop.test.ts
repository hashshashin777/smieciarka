import { squareCrop } from '../utils/squareCrop';
test('avatar crop keeps the full preview inside portrait and landscape images',()=>{
 expect(squareCrop(400,200,1,.5,.5)).toEqual({width:200,height:200,originX:100,originY:0});
 expect(squareCrop(200,400,2,1,1)).toEqual({width:100,height:100,originX:100,originY:300});
});

import { selectWindCourse } from './WindCourse'
self.addEventListener('message',(event:MessageEvent<number>)=>{
  if(Number.isInteger(event.data)&&event.data>=0&&event.data<=0xffffffff)
    postMessage(selectWindCourse(event.data))
})

import {it,expect,afterAll} from 'vitest'
process.env.DB_PATH=':memory:'
const {app,errors}=await import('../src/app')
const {simulate}=await import('../src/service')
app.use(errors)
const server=app.listen(0,'127.0.0.1')
await new Promise<void>(resolve=>server.once('listening',resolve))
const url='http://127.0.0.1:'+ (server.address() as {port:number}).port
async function api(path:string,token='',body?:unknown){return (await fetch(url+'/api/'+path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)})).json()}
afterAll(()=>server.close())
it('isolates carts and orders and advances delivery',async()=>{
 const p={city:'Bengaluru',diet:'veg',allergens:[]}
 const a=(await api('eval/token','',p)).token,b=(await api('eval/token','',p)).token
 const search=await api('restaurants?maxPrice=300',a),dish=search.restaurants[0].dishes[0]
 expect(dish.price).toBeLessThanOrEqual(300)
 await api('cart',a,{dish_id:dish.id,quantity:1})
 expect((await api('cart',b)).items).toHaveLength(0)
 const preview=await api('orders/preview',a,{})
 expect((await api('orders',b,{confirmation_id:preview.confirmation_id})).code).toBe('CONFIRMATION_REQUIRED')
 const order=await api('orders',a,{confirmation_id:preview.confirmation_id})
 expect(order.status).toBe('PLACED')
 expect((await api('orders/'+order.id,b)).code).toBe('ORDER_NOT_FOUND')
 process.env.STEP_MS='10';const timer=simulate()
 try{await expect.poll(async()=>(await api('orders/'+order.id,a)).status).toBe('DELIVERED')}finally{clearInterval(timer)}
})

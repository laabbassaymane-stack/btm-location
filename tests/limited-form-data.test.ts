import {test} from 'node:test'
import assert from 'node:assert/strict'
import {limitedFormData} from '../lib/limited-form-data'
test('paper-upload parser keeps multipart fields and file intact',async()=>{
 const form=new FormData();form.set('confirmed','true');form.set('file',new File(['TEST'],'copy.pdf'))
 const data=await limitedFormData(new Request('https://test.local',{method:'POST',body:form}),4096)
 assert.equal(data.get('confirmed'),'true');assert.equal(await (data.get('file') as File).text(),'TEST')
})
test('paper-upload parser bounds bodies without trusting content-length',async()=>{
 const request=new Request('https://test.local',{method:'POST',body:'x'.repeat(1024)})
 assert.equal(request.headers.get('content-length'),null)
 await assert.rejects(limitedFormData(request,100),/volumineuse/)
 const declared=new Request('https://test.local',{method:'POST',headers:{'Content-Length':'10000'},body:'small'})
 await assert.rejects(limitedFormData(declared,100),/volumineuse/)
})

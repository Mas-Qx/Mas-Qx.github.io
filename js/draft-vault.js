// The unlock key is non-exportable. Keep both the credential and its
// ciphertext separate from content. A tab may only replace the slot it read.
const encoder=new TextEncoder()
export function openVault(key,transaction){
  const aad=(kind,id)=>encoder.encode('Firefly:Mas-Qx/Mas-Qx.github.io:draft:v1:'+kind+':'+id)
  async function access(kind,...args){
    const result=await transaction(kind,...args)
    if(result.conflict)throw Object.assign(Error('另一标签页已更新草稿或更换了绑定。请先下载当前修改，再刷新。'),{conflict:true})
    return result.data
  }
  return {
    async read(kind){
      const row=await access(kind)
      if(!row)return null
      const {id,iv,box}=row
      const data=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(kind,id)},key,box)
      try{return {id,...JSON.parse(new TextDecoder().decode(data))}}
      finally{new Uint8Array(data).fill(0)}
    },
    async write(kind,expected,doc){
      if(!doc){
        if(expected)await access(kind,expected,null)
        return null
      }
      const iv=crypto.getRandomValues(new Uint8Array(12))
      const id=crypto.randomUUID()
      const bytes=encoder.encode(JSON.stringify(doc))
      try{
        const box=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(kind,id)},key,bytes)
        await access(kind,expected,{id,iv,box})
        return id
      }finally{bytes.fill(0)}
    }
  }
}

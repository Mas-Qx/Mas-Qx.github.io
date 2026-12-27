// Shared by Hexo, the public reader and the isolated editor.
;(function () {
  'use strict'
  const valid = (s, max, required = false) => typeof s === 'string' && s.length <= max &&
    !/[\0-\x08\x0b\x0c\x0e-\x1f]|github_pat_|gh[pousr]_[A-Za-z0-9]{24}/.test(s) && (!required || s.trim().length > 0)
  function validLink(s) {
    if (!s) return true
    if (!/^(?:\/(?!\/)|https:\/\/)/.test(s) || /[\s\\]/.test(s)) return false
    try {
      const u = new URL(s, 'https://mas-qx.github.io')
      return u.protocol === 'https:' && !u.username && !u.password
    } catch { return false }
  }
  function clean(p) {
    if (!p || !valid(p.name,40,true) || !valid(p.tagline,80) || !valid(p.signature,80) ||
        !valid(p.bio,2400,true) || !Array.isArray(p.topics) || !p.topics.length || p.topics.length > 16)
      throw Error('请检查昵称、签名、简介和话题数量。请勿填写密钥。')
    const {name,tagline,signature,bio} = p
    const topics = p.topics.map(({name,text,label,url},i)=>{
      if (!valid(name,24,true) || !valid(text,2000,true) || !valid(label,60) || !valid(url,1024) ||
          Boolean(label.trim()) !== Boolean(url) || !validLink(url))
        throw Error('请检查第 '+(i+1)+' 个话题。链接文字和地址需同时填写或留空，地址使用站内路径或 HTTPS。')
      return {name,text,label,url}
    })
    return {name,tagline,signature,bio,topics}
  }
  if(typeof module==='object'&&module.exports) module.exports={clean,validLink}
  else window.GlowProfileSchema=Object.freeze({clean,validLink})
})()

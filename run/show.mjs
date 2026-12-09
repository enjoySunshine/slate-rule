import {micromark, parse, preprocess, postprocess} from "micromark"
import {stream} from "micromark/stream"
function types(md) {
  const ev = postprocess(parse().document().write(preprocess()(md, undefined, true)))
  return ev.filter(e => e[0] === "enter").map(e => e[1].type)
}
function byteHtml(md) {
  return new Promise((resolve) => {
    const s = stream()
    let out = ""
    s.on("data", (c) => { out += c })
    s.on("end", () => resolve(out))
    for (let i = 0; i < md.length; i++) s.write(md[i])
    s.end()
  })
}
const rows = [ ["tri", "***bold***\n"], ["two", "**b**\n"], ["one", "*b*\n"] ]
for (const [name, md] of rows) {
  const html = micromark(md)
  const cut = await byteHtml(md)
  console.log(name)
  console.log("types", types(md).join(","))
  console.log("whole", JSON.stringify(html))
  console.log("byte", JSON.stringify(cut))
  console.log("same", html === cut)
}

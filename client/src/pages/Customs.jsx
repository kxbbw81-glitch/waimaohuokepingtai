import { useEffect, useState } from "react";
import { Download, Upload, RefreshCw, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { request, getToken } from "../api.js";

const toBase64 = file => new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error("文件读取失败"));reader.readAsDataURL(file);});
export function Customs({plan,onError}) {
  const [file,setFile]=useState(null), [imports,setImports]=useState([]), [result,setResult]=useState(null);
  const [country,setCountry]=useState(""), [keyword,setKeyword]=useState(""), [sort,setSort]=useState("matchScore");
  const [busy,setBusy]=useState(false), [error,setError]=useState(""), [page,setPage]=useState(0);
  const can=plan?.isAdmin||plan?.features?.customs_import;
  const month=new Date();month.setDate(1);month.setHours(0,0,0,0);
  const used=imports.filter(i=>new Date(i.createdAt)>=month).reduce((n,i)=>n+i.rowCount,0);
  async function load(){const data=await request("/customs/imports");setImports(data.imports);}
  useEffect(()=>{if(can)load().catch(e=>setError(e.message));},[can]);
  function failure(e){setError(e.message);onError?.(e);}
  async function openBatch(item){
    setBusy(true);setError("");
    try{const data=await request(`/customs/imports/${item.id}/records`);setResult({import:item,records:data.records});setCountry("");setKeyword("");setPage(0);}
    catch(e){failure(e);}finally{setBusy(false);}
  }
  async function upload(){
    setBusy(true);setError("");
    try {
      if(!file)throw new Error("请选择文件");if(file.size>8*1024*1024)throw new Error("文件不能超过8MB");
      const data=await request("/customs/imports",{method:"POST",body:{fileName:file.name,fileBase64:await toBase64(file)}});
      setResult(data);setCountry("");setKeyword("");setPage(0);await load();
    }catch(e){failure(e);}finally{setBusy(false);}
  }
  async function template(){
    try{const response=await fetch("/api/customs/template",{headers:{Authorization:`Bearer ${getToken()}`}});
      if(!response.ok)throw new Error("模板下载失败，请检查套餐权限");
      const url=URL.createObjectURL(await response.blob()),a=document.createElement("a");a.href=url;a.download="海关数据导入模板.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){failure(e);}
  }
  async function remove(item){
    if(!window.confirm(`删除导入批次“${item.fileName}”？已加入台账的客户不会被删除。`))return;
    setBusy(true);
    try{await request(`/customs/imports/${item.id}`,{method:"DELETE"});if(result?.import.id===item.id)setResult(null);await load();}catch(e){failure(e);}finally{setBusy(false);}
  }
  const records=(result?.records||[]).filter(r=>(!country||r.country.toLowerCase().includes(country.toLowerCase()))&&
    (!keyword||[r.importerName,r.productName,r.hsCode].join(" ").toLowerCase().includes(keyword.toLowerCase())))
    .sort((a,b)=>Number(b[sort])-Number(a[sort]));
  const pages=Math.max(1,Math.ceil(records.length/20)),current=Math.min(page,pages-1);
  if(!can)return <section className="emptyState"><h2>海关数据</h2><p>需增长版授权后导入与筛选。</p></section>;
  return <section className="view"><div className="viewHeading"><div><h2>海关数据导入筛选</h2><p>导入后核对交易记录，再选择需要纳入台账的客户。</p></div><button className="secondaryButton adminAction" onClick={template}><Download size={16}/>下载标准模板</button></div>
    <div className="usageStrip"><span className="usageChip">本月已导入 <b>{used} / {plan?.quotas?.customsRecordsPerMonth??"不限"} 条</b></span></div>
    {error&&<p role="alert" className="formError">{error}</p>}
    <section className="modulePanel"><div className="panelBody">
      <div className="adminToolbar"><label className="fileDrop"><input type="file" accept=".csv,.tsv,.xlsx,.xls" disabled={busy} onChange={e=>setFile(e.target.files?.[0]||null)}/><span>{file?.name||"选择 CSV、TSV 或 Excel 文件"}</span></label><button className="primaryButton adminAction" disabled={busy||!file} onClick={upload}><Upload size={16}/>{busy?"处理中":"开始导入"}</button></div>
      <h3>导入历史</h3><div className="adminToolbar"><select aria-label="导入历史" value={result?.import.id||""} disabled={busy} onChange={e=>{const item=imports.find(i=>i.id===e.target.value);if(item)openBatch(item);}}><option value="">选择导入批次</option>{imports.map(i=><option key={i.id} value={i.id}>{i.fileName} · {i.rowCount} 条 · {i.createdAt.slice(0,10)}</option>)}</select><button className="iconButton" title="刷新批次" aria-label="刷新批次" onClick={()=>load().catch(failure)}><RefreshCw size={16}/></button>{result&&<button className="iconButton" title="删除批次" aria-label="删除批次" disabled={busy} onClick={()=>remove(result.import)}><Trash2 size={16}/></button>}</div>
      {!imports.length&&<p>暂无导入记录。</p>}
      {result&&<><p className="saveToast">{result.import.fileName} · {result.records.length} 条{result.usedTemplate?" · 标准模板直读":""}</p>
        {!!result.rowErrors?.length&&<ul>{result.rowErrors.map((e,i)=><li key={i}>第 {e.row} 行：{e.message}</li>)}</ul>}
        <div className="adminToolbar"><input aria-label="国家筛选" placeholder="国家筛选（如 Netherlands）" value={country} onChange={e=>{setCountry(e.target.value);setPage(0);}}/><input aria-label="产品筛选" placeholder="产品 / 公司 / HS 编码" value={keyword} onChange={e=>{setKeyword(e.target.value);setPage(0);}}/><select aria-label="排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="matchScore">按匹配分排序</option><option value="transactionCount">按交易数量排序</option></select><button className="secondaryButton" onClick={()=>{setCountry("");setKeyword("");setPage(0);}}>清空筛选</button></div>
        <div className="adminDataScroll"><table className="leadTable"><thead><tr><th>进口商</th><th>国家</th><th>产品</th><th>HS编码</th><th>交易日期</th><th>交易数量</th><th>匹配分</th></tr></thead><tbody>{records.slice(current*20,(current+1)*20).map(r=><tr key={r.id}><td>{r.importerName}</td><td>{r.country}</td><td>{r.productName}</td><td>{r.hsCode||"-"}</td><td>{r.transactionDate||"-"}</td><td>{r.transactionCount}</td><td>{r.matchScore}</td></tr>)}</tbody></table></div>
        {!records.length&&<p>没有匹配记录，请调整或清空筛选条件。</p>}<div className="adminPager"><span>{records.length} 条 · 第 {current+1}/{pages} 页</span><button className="iconButton" title="上一页" aria-label="上一页海关" disabled={!current} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button><button className="iconButton" title="下一页" aria-label="下一页海关" disabled={current>=pages-1} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button></div>
      </>}
    </div></section></section>;
}

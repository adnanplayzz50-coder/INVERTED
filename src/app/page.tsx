"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AudioLines, Clapperboard, Code2, FolderGit2, Settings, Search, LogOut, Plus, Upload, Github, Sparkles, HardDrive, Moon, Sun, Menu, X, ArrowUpRight, Music2, Play, FileCode2, ShieldCheck } from "lucide-react";
import MoviesTv from "./components/MoviesTv";

type Section = "Home"|"Video Viewer"|"Music Library"|"Movies & TV"|"AI GitHub Workspace"|"Settings";
type IntegrationStatus = { status: "configured" | "incomplete" | "checking" | "error"; message: string; missing?: string[] }; 
type ConfigurationStatus = { github: IntegrationStatus; supabase: IntegrationStatus; ai: IntegrationStatus; security: IntegrationStatus };
type GitHubRepo = { fullName: string; defaultBranch: string; private: boolean; url: string };
type GitHubAccount = { login: string; avatarUrl: string };
type PreparedChange = { path: string; content: string; reason: string; action: "create" | "edit" };
type PreparedMeta = { repo: string; branch: string; baseSha: string; summary: string };
type MediaItem = { name: string; path: string; size: number | null; mimeType: string | null; createdAt?: string; url: string | null };
const nav: {name:Section;icon:typeof Clapperboard;desc:string}[] = [
  {name:"Home",icon:FolderGit2,desc:"Your overview"},
  {name:"Video Viewer",icon:Clapperboard,desc:"Your video collection"},
  {name:"Music Library",icon:AudioLines,desc:"Songs and playlists"},\n  {name:"Movies & TV",icon:Clapperboard,desc:"Browse movies and series"},
  {name:"AI GitHub Workspace",icon:Code2,desc:"Build directly with AI"},
  {name:"Settings",icon:Settings,desc:"Workspace preferences"},
];
export default function Dashboard() {
  const [section,setSection] = useState<Section>("Home");
  const [mobile,setMobile] = useState(false);
  const [light,setLight] = useState(false);
  const [query,setQuery] = useState("");
  const [configuration,setConfiguration] = useState<ConfigurationStatus | null>(null);
  const [configurationLoading,setConfigurationLoading] = useState(false);
  const [configurationRefresh,setConfigurationRefresh] = useState(0);
  const [githubAccount,setGithubAccount] = useState<GitHubAccount | null>(null);
  const [githubRepos,setGithubRepos] = useState<GitHubRepo[]>([]);
  const [selectedRepo,setSelectedRepo] = useState("");
  const [githubLoading,setGithubLoading] = useState(false);
  const [githubError,setGithubError] = useState("");
  const [workspaceBranch,setWorkspaceBranch] = useState("");
  const [uploadFiles,setUploadFiles] = useState<File[]>([]);
  const [dragActive,setDragActive] = useState(false);
  const [preparing,setPreparing] = useState(false);
  const [applying,setApplying] = useState(false);
  const [workspaceError,setWorkspaceError] = useState("");
  const [preparedChanges,setPreparedChanges] = useState<PreparedChange[]>([]);
  const [preparedMeta,setPreparedMeta] = useState<PreparedMeta | null>(null);
  const [commitUrl,setCommitUrl] = useState("");
  const [mediaItems,setMediaItems] = useState<MediaItem[]>([]);
  const [mediaLoading,setMediaLoading] = useState(false);
  const [mediaUploading,setMediaUploading] = useState(false);
  const [mediaError,setMediaError] = useState("");
  const router=useRouter();
  useEffect(() => {
    if (section !== "Settings") return;
    let active = true;
    setConfigurationLoading(true);
    fetch("/api/configuration", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Could not check configuration. Refresh and try again.");
        return response.json() as Promise<ConfigurationStatus>;
      })
      .then(data => { if (active) setConfiguration(data); })
      .catch(error => {
        if (!active) return;
        const failed = { status: "error" as const, message: error instanceof Error ? error.message : "Configuration check failed." };
        setConfiguration({ github: failed, supabase: failed, ai: failed, security: failed });
      })
      .finally(() => { if (active) setConfigurationLoading(false); });
    return () => { active = false; };
  }, [section, configurationRefresh]);
  useEffect(() => {
    if (section !== "AI GitHub Workspace") return;
    let active = true;
    setGithubLoading(true);
    setGithubError("");
    fetch("/api/github/me", { cache: "no-store" })
      .then(async response => {
        if (response.status === 401) return null;
        if (!response.ok) throw new Error("Could not verify the GitHub connection.");
        return response.json();
      })
      .then(async account => {
        if (!active) return;
        if (!account) { setGithubAccount(null); setGithubRepos([]); return; }
        setGithubAccount(account.user);
        const response = await fetch("/api/github/repos", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load repositories.");
        if (!active) return;
        setGithubRepos(data.repos || []);
        setSelectedRepo(current => current || data.repos?.[0]?.fullName || "");
        setWorkspaceBranch(current => current || data.repos?.[0]?.defaultBranch || "main");
      })
      .catch(error => { if (active) setGithubError(error instanceof Error ? error.message : "GitHub connection check failed."); })
      .finally(() => { if (active) setGithubLoading(false); });
    return () => { active = false; };
  }, [section]);
  async function loadMedia(folder: "videos" | "music") {
    setMediaLoading(true); setMediaError("");
    try {
      const response = await fetch("/api/media?folder=" + folder, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load your media.");
      setMediaItems(data.items || []);
    } catch (error) { setMediaError(error instanceof Error ? error.message : "Could not load your media."); }
    finally { setMediaLoading(false); }
  }
  async function uploadMedia(file: File, folder: "videos" | "music") {
    setMediaUploading(true); setMediaError("");
    try {
      const prepared = await fetch("/api/media", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, folder, contentType: file.type || (folder === "music" ? "audio/mpeg" : "video/mp4") }) });
      const target = await prepared.json();
      if (!prepared.ok) throw new Error(target.error || "Could not prepare the upload.");
      const uploaded = await fetch(target.uploadUrl, { method: "PUT", headers: { "Content-Type": target.contentType || file.type || "application/octet-stream", "x-upsert": "false" }, body: file });
      if (!uploaded.ok) {
        const detail = await uploaded.text();
        throw new Error("Supabase upload failed (" + uploaded.status + "): " + detail.slice(0, 240));
      }
      await loadMedia(folder);
    } catch (error) { setMediaError(error instanceof Error ? error.message : "Upload failed."); }
    finally { setMediaUploading(false); }
  }
  async function deleteMedia(path: string, folder: "videos" | "music") {
    if (!window.confirm("Permanently delete this file from your private cloud library?")) return;
    setMediaError("");
    try {
      const response = await fetch("/api/media?path=" + encodeURIComponent(path), { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Delete failed.");
      await loadMedia(folder);
    } catch (error) { setMediaError(error instanceof Error ? error.message : "Delete failed."); }
  }
  function addUploadFiles(list: FileList | File[]) {
    const incoming = Array.from(list).filter(file => !file.type.startsWith("image/") && file.size <= 1_000_000);
    setUploadFiles(current => [...current, ...incoming].slice(0, 10));
    setPreparedChanges([]); setPreparedMeta(null); setCommitUrl(""); setWorkspaceError("");
  }
  async function prepareWorkspaceChanges() {
    if (!selectedRepo || !workspaceBranch.trim() || !query.trim()) return;
    setPreparing(true); setWorkspaceError(""); setPreparedChanges([]); setPreparedMeta(null); setCommitUrl("");
    try {
      const files = await Promise.all(uploadFiles.map(file => new Promise<{name:string;content:string}>((resolve,reject) => {
        const reader = new FileReader(); reader.onload = () => resolve({ name: file.name, content: String(reader.result || "") }); reader.onerror = () => reject(new Error("Could not read " + file.name)); reader.readAsText(file);
      })));
      const response = await fetch("/api/github/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repo: selectedRepo, branch: workspaceBranch, instruction: query, files }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "AI could not prepare the changes.");
      setPreparedChanges(data.changes); setPreparedMeta({ repo: data.repo, branch: data.branch, baseSha: data.baseSha, summary: data.summary });
    } catch (error) { setWorkspaceError(error instanceof Error ? error.message : "Preparation failed."); }
    finally { setPreparing(false); }
  }
  async function applyWorkspaceChanges() {
    if (!preparedMeta || !preparedChanges.length) return;
    setApplying(true); setWorkspaceError("");
    try {
      const response = await fetch("/api/github/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...preparedMeta, changes: preparedChanges }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "GitHub commit failed.");
      setCommitUrl(data.url); setPreparedChanges([]); setPreparedMeta(null); setUploadFiles([]);
    } catch (error) { setWorkspaceError(error instanceof Error ? error.message : "Commit failed."); }
    finally { setApplying(false); }
  }
  async function disconnectGitHub() {
    await fetch("/api/github/disconnect", { method: "POST" });
    setGithubAccount(null); setGithubRepos([]); setSelectedRepo(""); setGithubError("");
  }
  async function logout(){await fetch("/api/logout",{method:"POST"});router.replace("/login");router.refresh();}
  const cards = [
    {name:"Video Viewer" as Section,desc:"Upload, organize and watch your videos from anywhere.",icon:Clapperboard,tag:"MEDIA"},
    {name:"Music Library" as Section,desc:"Keep your tracks, playlists and listening queue together.",icon:AudioLines,tag:"AUDIO"},\n    {name:"Movies & TV" as Section,desc:"Discover films and TV series with protected stream playback.",icon:Clapperboard,tag:"CINEMA"},
    {name:"AI GitHub Workspace" as Section,desc:"Give AI files and paths, then review changes before committing.",icon:Code2,tag:"DEVELOPMENT"},
  ];
  return <div className={light?"light min-h-screen bg-[#f4f6fa] text-slate-900":"min-h-screen"}>
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-30 flex w-[264px] flex-col border-r border-white/10 bg-[#0b0d12] p-5 transition-transform lg:static lg:translate-x-0 ${mobile?"translate-x-0":"-translate-x-full"}`}>
        <div className="mb-10 flex items-center justify-between"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl border border-red-500/40 bg-red-500/10 text-xl font-black italic text-red-500">I</div><div><div className="font-black tracking-[.18em]">INVERTED</div><div className="text-[10px] tracking-[.2em] text-zinc-500">PRIVATE WORKSPACE</div></div></div><button className="lg:hidden text-zinc-400" onClick={()=>setMobile(false)}><X/></button></div>
        <div className="mb-3 px-3 text-[10px] font-bold tracking-[.2em] text-zinc-600">WORKSPACE</div>
        <nav className="space-y-1">{nav.map(item=><button key={item.name} onClick={()=>{setSection(item.name);setMobile(false)}} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${section===item.name?"border border-red-500/20 bg-red-500/10 text-white":"text-zinc-400 hover:bg-white/5 hover:text-white"}`}><item.icon size={18} className={section===item.name?"text-red-400":""}/><span className="flex-1 text-sm font-medium">{item.name}</span>{section===item.name&&<span className="h-1.5 w-1.5 rounded-full bg-red-500"/>}</button>)}</nav>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/[.03] p-4"><div className="mb-2 flex items-center gap-2 text-xs font-semibold"><ShieldCheck size={15} className="text-emerald-400"/> Private session</div><p className="text-xs leading-5 text-zinc-500">Your workspace is protected. Media and GitHub integrations are configured separately.</p><button onClick={logout} className="mt-4 flex items-center gap-2 text-xs text-zinc-400 hover:text-white"><LogOut size={14}/> Sign out</button></div>
      </aside>
      {mobile&&<button aria-label="Close menu" onClick={()=>setMobile(false)} className="fixed inset-0 z-20 bg-black/60 lg:hidden"/>}
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex h-[76px] items-center justify-between border-b border-white/10 bg-[#08090d]/85 px-5 backdrop-blur-xl sm:px-8">
          <div className="flex items-center gap-3"><button className="lg:hidden text-zinc-400" onClick={()=>setMobile(true)}><Menu/></button><div><div className="text-sm font-semibold">{section}</div><div className="text-xs text-zinc-500">{nav.find(n=>n.name===section)?.desc}</div></div></div>
          <div className="flex items-center gap-2"><button onClick={()=>setLight(!light)} aria-label="Toggle theme" className="btn-ghost !rounded-full !p-2.5">{light?<Moon size={17}/>:<Sun size={17}/>}</button><div className="hidden h-9 w-9 place-items-center rounded-full border border-red-500/30 bg-red-500/10 text-sm font-bold text-red-400 sm:grid">IN</div></div>
        </header>
        <div className="mx-auto max-w-[1400px] p-5 sm:p-8">
          {section==="Home"&&<div className="fade-in">
            <div className="relative mb-8 overflow-hidden rounded-3xl border border-red-500/20 bg-gradient-to-br from-[#241014] via-[#151018] to-[#10131b] p-7 sm:p-10"><div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border-[40px] border-red-500/10"/><div className="relative max-w-2xl"><div className="mb-4 inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-red-300"><Sparkles size={13}/> YOUR SPACE. YOUR RULES.</div><h1 className="text-3xl font-black tracking-tight sm:text-5xl">Everything you need.<br/><span className="text-red-500">Nothing in your way.</span></h1><p className="mt-4 max-w-xl text-sm leading-6 text-zinc-400 sm:text-base">A private home for your media and development workflow. Pick up where you left off.</p><button onClick={()=>setSection("AI GitHub Workspace")} className="btn-primary mt-6 inline-flex items-center gap-2">Open workspace <ArrowUpRight size={16}/></button></div></div>
            <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-bold">Your workspace</h2><p className="mt-1 text-xs text-zinc-500">Choose where you want to go.</p></div><span className="text-xs text-zinc-500">03 MODULES</span></div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{cards.map((card,i)=><button key={card.name} onClick={()=>setSection(card.name)} className="surface group p-5 text-left transition duration-200 hover:-translate-y-1 hover:border-red-500/40"><div className="mb-7 flex items-center justify-between"><div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-red-400"><card.icon size={22}/></div><span className="text-[10px] font-bold tracking-[.18em] text-zinc-600">{card.tag}</span></div><h3 className="text-base font-bold">{card.name}</h3><p className="mt-2 min-h-10 text-sm leading-5 text-zinc-500">{card.desc}</p><div className="mt-6 flex items-center justify-between text-xs font-semibold text-zinc-400 group-hover:text-red-400"><span>Open module</span><ArrowUpRight size={16}/></div></button>)}</div>
            <div className="mt-6 grid gap-4 md:grid-cols-2"><div className="surface flex items-center gap-4 p-5"><div className="rounded-xl bg-white/5 p-3 text-zinc-400"><HardDrive/></div><div><div className="text-sm font-semibold">Cloud storage</div><div className="mt-1 text-xs text-zinc-500">Connect Supabase to enable persistent uploads.</div></div></div><div className="surface flex items-center gap-4 p-5"><div className="rounded-xl bg-white/5 p-3 text-zinc-400"><Github/></div><div><div className="text-sm font-semibold">GitHub connection</div><div className="mt-1 text-xs text-zinc-500">Connect an OAuth app to edit repositories.</div></div></div></div>
          </div>}
          {section==="Video Viewer"&&<Module title="Video Viewer" subtitle="Upload, stream and manage videos stored in your private Supabase bucket." icon={<Clapperboard size={22}/>}><div className="surface mb-5 flex flex-wrap items-center justify-between gap-4 p-5"><div><h3 className="font-semibold">Your cloud videos</h3><p className="mt-1 text-xs text-zinc-500">Private storage · MP4, WebM, MOV and OGG · up to 100 MB per file</p></div><label className={`btn-primary inline-flex cursor-pointer items-center gap-2 ${mediaUploading?"pointer-events-none opacity-50":""}`}><Upload size={16}/>{mediaUploading?"Uploading…":"Upload video"}<input type="file" accept="video/mp4,video/webm,video/quicktime,video/ogg,.mkv" className="hidden" disabled={mediaUploading} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadMedia(file,"videos");e.currentTarget.value="";}}/></label></div>{mediaError&&<p role="alert" className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{mediaError}</p>}{mediaLoading?<div className="surface p-10 text-center text-sm text-zinc-400">Loading your videos…</div>:mediaItems.length===0?<div className="surface p-10 text-center"><Clapperboard size={30} className="mx-auto mb-3 text-zinc-500"/><h3 className="font-semibold">No videos yet</h3><p className="mt-2 text-sm text-zinc-500">Upload a video and it will be saved in your private inverted-media bucket.</p></div>:<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{mediaItems.map(item=><div key={item.path} className="surface overflow-hidden"><div className="aspect-video bg-black">{item.url?<video src={item.url} controls preload="metadata" className="h-full w-full object-contain"/>:<div className="grid h-full place-items-center text-sm text-zinc-500">Preview unavailable</div>}</div><div className="flex items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.name}</p><p className="mt-1 text-xs text-zinc-500">{item.size?((item.size/1048576).toFixed(1)+" MB"):"Video"}</p></div><button onClick={()=>void deleteMedia(item.path,"videos")} className="rounded-lg p-2 text-zinc-500 hover:bg-red-500/10 hover:text-red-400" title="Delete video"><X size={17}/></button></div></div>)}</div>}</Module>}
          {section==="Movies & TV"&&<MoviesTv/>}\n          {section==="Music Library"&&<Module title="Music Library" subtitle="Upload and listen to your music from your private cloud library." icon={<Music2 size={22}/>}><div className="surface mb-5 flex flex-wrap items-center justify-between gap-4 p-5"><div><h3 className="font-semibold">Your music collection</h3><p className="mt-1 text-xs text-zinc-500">Private storage · MP3, M4A, WAV, OGG and FLAC · up to 25 MB per file</p></div><label className={`btn-primary inline-flex cursor-pointer items-center gap-2 ${mediaUploading?"pointer-events-none opacity-50":""}`}><Upload size={16}/>{mediaUploading?"Uploading…":"Add music"}<input type="file" accept="audio/*,.flac,.m4a" className="hidden" disabled={mediaUploading} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadMedia(file,"music");e.currentTarget.value="";}}/></label></div>{mediaError&&<p role="alert" className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{mediaError}</p>}{mediaLoading?<div className="surface p-10 text-center text-sm text-zinc-400">Loading your music…</div>:mediaItems.length===0?<div className="surface p-10 text-center"><AudioLines size={30} className="mx-auto mb-3 text-zinc-500"/><h3 className="font-semibold">Your library is empty</h3><p className="mt-2 text-sm text-zinc-500">Add a song and it will be saved across your sessions and devices.</p></div>:<div className="space-y-3">{mediaItems.map(item=><div key={item.path} className="surface flex flex-wrap items-center gap-4 p-4"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-red-500/10 text-red-400"><Music2 size={20}/></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.name}</p><p className="mt-1 text-xs text-zinc-500">{item.size?((item.size/1048576).toFixed(1)+" MB"):"Audio"}</p></div>{item.url&&<audio src={item.url} controls preload="none" className="h-9 max-w-full"/>}<button onClick={()=>void deleteMedia(item.path,"music")} className="rounded-lg p-2 text-zinc-500 hover:bg-red-500/10 hover:text-red-400" title="Delete song"><X size={17}/></button></div>)}</div>}</Module>}
          {section==="AI GitHub Workspace"&&<Module title="AI GitHub Workspace" subtitle="Upload files, describe the destination and let AI update your repository." icon={<Code2 size={22}/>}><div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"><div className="surface p-5"><div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2 text-sm font-semibold"><Github size={17}/> Repository context</div><span className={`rounded-full px-2.5 py-1 text-[10px] ${githubAccount ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>{githubLoading ? "CHECKING…" : githubAccount ? "CONNECTED" : "NOT CONNECTED"}</span></div>{githubAccount ? <><div className="mb-4 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3"><img src={githubAccount.avatarUrl} alt="" className="h-9 w-9 rounded-full"/><div className="min-w-0 flex-1"><div className="text-sm font-semibold">@{githubAccount.login}</div><div className="text-xs text-zinc-500">GitHub account connected</div></div><button onClick={disconnectGitHub} className="text-xs text-zinc-400 hover:text-red-400">Disconnect</button></div><label className="mb-2 block text-xs text-zinc-500">Repository</label><select className="field" value={selectedRepo} onChange={e=>{setSelectedRepo(e.target.value);setWorkspaceBranch(githubRepos.find(repo=>repo.fullName===e.target.value)?.defaultBranch || "main");setPreparedChanges([]);setPreparedMeta(null);}}><option value="">Choose a repository</option>{githubRepos.map(repo=><option key={repo.fullName} value={repo.fullName}>{repo.fullName}{repo.private ? " · Private" : ""}</option>)}</select><label className="mb-2 mt-4 block text-xs text-zinc-500">Branch</label><input className="field" value={workspaceBranch} onChange={e=>setWorkspaceBranch(e.target.value)} placeholder="main"/><p className="mt-2 text-xs text-zinc-500">{githubRepos.length} repositories available.</p></> : <a href="/api/github/connect" className="btn-primary flex w-full items-center justify-center gap-2"><Github size={17}/> Connect GitHub</a>}</div><div className="surface p-5"><div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2 text-sm font-semibold"><Upload size={17}/> Upload source files</div><span className="text-[10px] text-zinc-500">UP TO 10 FILES</span></div><label onDragOver={e=>{e.preventDefault();setDragActive(true);}} onDragLeave={()=>setDragActive(false)} onDrop={e=>{e.preventDefault();setDragActive(false);addUploadFiles(e.dataTransfer.files);}} className={`flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-5 text-center transition ${dragActive ? "border-red-400 bg-red-500/10" : "border-white/20 bg-black/20 hover:border-red-500/50"}`}><Upload size={25} className="mb-2 text-zinc-400"/><span className="text-sm font-semibold">Drag and drop files here</span><span className="mt-1 text-xs text-zinc-500">or click to browse · text and code files · max 1 MB each</span><input type="file" multiple className="hidden" onChange={e=>{if(e.target.files)addUploadFiles(e.target.files);e.currentTarget.value="";}}/></label>{uploadFiles.length>0&&<div className="mt-3 space-y-2">{uploadFiles.map((file,index)=><div key={file.name+index} className="flex items-center gap-2 rounded-lg bg-white/[.04] px-3 py-2 text-xs"><FileCode2 size={15} className="text-red-300"/><span className="min-w-0 flex-1 truncate">{file.name}</span><span className="text-zinc-500">{(file.size/1024).toFixed(1)} KB</span><button onClick={()=>setUploadFiles(items=>items.filter((_,i)=>i!==index))} className="text-zinc-500 hover:text-red-400" aria-label={"Remove "+file.name}><X size={14}/></button></div>)}</div>}</div><div className="surface p-5 xl:col-span-2"><div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={17} className="text-red-400"/> AI instructions</div><span className="text-[10px] text-zinc-500">GEMINI / CONFIGURED AI</span></div><textarea value={query} onChange={e=>{setQuery(e.target.value);setPreparedChanges([]);setPreparedMeta(null);}} className="field min-h-32 resize-y" placeholder={"Tell the AI exactly what to do and where. Example: Add the uploaded ChatView.tsx at src/components/chat/ChatView.tsx. Read the existing route and related components first, update imports if needed, and preserve the current design."}/><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-zinc-500">AI reads repository context, creates complete file updates, then lets you review before committing.</p><button disabled={!githubAccount||!selectedRepo||!query.trim()||preparing} onClick={prepareWorkspaceChanges} className="btn-primary inline-flex items-center justify-center gap-2 disabled:opacity-40"><Sparkles size={16}/>{preparing?"Preparing changes…":"Prepare AI changes"}</button></div>{workspaceError&&<p role="alert" className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{workspaceError}</p>}{preparedMeta&&preparedChanges.length>0&&<div className="mt-5 rounded-xl border border-emerald-500/20 bg-emerald-500/[.04] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><div className="font-semibold text-emerald-300">Review before committing</div><p className="mt-1 text-sm text-zinc-400">{preparedMeta.summary}</p></div><span className="text-xs text-zinc-500">{preparedChanges.length} file(s) · {preparedMeta.branch}</span></div><div className="mt-4 space-y-3">{preparedChanges.map((change,index)=><details key={change.path} className="rounded-lg border border-white/10 bg-black/20 p-3"><summary className="cursor-pointer text-sm"><span className={change.action==="create"?"text-emerald-300":"text-amber-300"}>{change.action==="create"?"NEW":"EDIT"}</span><span className="ml-2 font-mono">{change.path}</span></summary><p className="mt-2 text-xs text-zinc-400">{change.reason}</p><pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/40 p-3 text-xs text-zinc-300">{change.content}</pre></details>)}</div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><button onClick={()=>{setPreparedChanges([]);setPreparedMeta(null);}} className="btn-ghost text-sm">Discard review</button><button disabled={applying} onClick={applyWorkspaceChanges} className="btn-primary inline-flex items-center gap-2 disabled:opacity-40">{applying?"Committing…":"Approve & commit to GitHub"}</button></div></div>}{commitUrl&&<p className="mt-4 text-sm text-emerald-300">Committed successfully: <a href={commitUrl} target="_blank" rel="noreferrer" className="underline">View GitHub commit ↗</a></p>}</div></div></Module>}
          {section==="Settings"&&<Module title="Settings" subtitle="Manage connections and workspace preferences." icon={<Settings size={22}/>}><div className="grid gap-4 lg:grid-cols-2"><Setting title="GitHub OAuth" detail="Connect your GitHub account to select repositories, read files and prepare commits." status={configurationLoading ? {status:"checking",message:"Checking server configuration…"} : configuration?.github ?? {status:"checking",message:"Waiting for configuration check…"}}/><Setting title="Supabase storage" detail="Private inverted-media bucket for persistent videos and music." status={configurationLoading ? {status:"checking",message:"Checking server configuration…"} : configuration?.supabase ?? {status:"checking",message:"Waiting for configuration check…"}}/><Setting title="AI provider" detail="Server-side AI API endpoint, key and model." status={configurationLoading ? {status:"checking",message:"Checking server configuration…"} : configuration?.ai ?? {status:"checking",message:"Waiting for configuration check…"}}/><Setting title="Security" detail="Signed, HTTP-only session cookie protection." status={configurationLoading ? {status:"checking",message:"Checking server configuration…"} : configuration?.security ?? {status:"checking",message:"Waiting for configuration check…"}}/></div><div className="mt-4 flex items-center justify-between"><p className="text-xs text-zinc-500">Only configuration status is shown. Secret values stay on the server.</p><button onClick={() => setConfigurationRefresh(value => value + 1)} className="btn-ghost text-xs">Refresh status</button></div><div className="surface mt-4 p-5"><h3 className="font-semibold">Environment variables</h3><p className="mt-2 text-sm leading-6 text-zinc-500">Add the values from <code className="text-red-300">.env.example</code> to your Vercel project settings. Keep service-role keys, OAuth secrets, AI keys, and the site password server-side only.</p><button onClick={()=>navigator.clipboard?.writeText("SITE_PASSWORD=\nAUTH_SECRET=\nSUPABASE_URL=\nSUPABASE_ANON_KEY=\nSUPABASE_SERVICE_ROLE_KEY=\nGITHUB_CLIENT_ID=\nGITHUB_CLIENT_SECRET=\nAI_API_KEY=\nAI_API_URL=\nAI_MODEL=\nTMDB_API_KEY=\nSTREAM_EMBED_HOSTS=")} className="btn-ghost mt-4">Copy variable names</button></div></Module>}
        </div>
      </main>
    </div>
  </div>;
}
function Module({title,subtitle,icon,children}:{title:string;subtitle:string;icon:React.ReactNode;children:React.ReactNode}) { return <div className="fade-in"><div className="mb-6 flex items-center gap-3"><div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-red-400">{icon}</div><div><h1 className="text-2xl font-bold">{title}</h1><p className="mt-1 text-sm text-zinc-500">{subtitle}</p></div></div>{children}</div>; }
function Setting({title,detail,status}:{title:string;detail:string;status:IntegrationStatus}) {
  const tone = status.status === "configured" ? "text-emerald-400" : status.status === "checking" ? "text-zinc-400" : status.status === "error" ? "text-red-400" : "text-amber-300";
  const label = status.status === "configured" ? "Configured" : status.status === "checking" ? "Checking…" : status.status === "error" ? "Check failed" : "Needs attention";
  return <div className="surface p-5"><div className="flex items-center justify-between gap-3"><div className="font-semibold">{title}</div><span className={`text-xs font-semibold ${tone}`}>{label}</span></div><p className="mt-2 text-sm leading-6 text-zinc-500">{detail}</p><div className={`mt-4 text-xs font-medium ${tone}`}>{status.message}</div>{status.missing?.length ? <div className="mt-2 text-xs text-zinc-500">Missing: {status.missing.join(", ")}</div> : null}</div>;
}

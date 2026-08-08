import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useGetBotLogs, useGetBotStatus, useHealthCheck, useStartBot, useStopBot, useUpdateBotConfig, getGetBotStatusQueryKey, getGetBotLogsQueryKey } from '@workspace/api-client-react';
import type { BotConfig, BotConfigInput, BotStatusState } from '@workspace/api-client-react';
import { Activity, AlertCircle, CircleStop, Clock3, Loader2, MessageSquare, Play, RefreshCw, RotateCcw, Save, Send, ShieldCheck, TerminalSquare, Wifi, WifiOff } from 'lucide-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Route, Switch as RouterSwitch, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();
const fallbackConfig: BotConfig = { whitelist: '', dryRun: true, headless: false, pollSeconds: 5, historyFile: 'bot-history.jsonl', historyLineCount: 0 };

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

function Router() {
  return <ErrorBoundary resetKey="/"><RouterSwitch><Route path="/" component={ControlRoom} /><Route component={() => <div className="min-h-dvh grid place-items-center text-muted-foreground">This control room is not available here.</div>} /></RouterSwitch></ErrorBoundary>;
}

function ControlRoom() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const health = useHealthCheck({ query: { queryKey: ['/api/healthz'], refetchInterval: 15000 } });
  const status = useGetBotStatus({ query: { queryKey: getGetBotStatusQueryKey(), refetchInterval: 3000 } });
  const logs = useGetBotLogs({ query: { queryKey: getGetBotLogsQueryKey(), refetchInterval: 3000 } });
  const updateConfig = useUpdateBotConfig();
  const start = useStartBot();
  const stop = useStopBot();
  const serverConfig = status.data?.config ?? fallbackConfig;
  const [config, setConfig] = useState<BotConfigInput>(serverConfig);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    if (status.data?.config) { setConfig(status.data.config); setSaved(true); }
  }, [status.data?.config]);

  const state = status.data?.state ?? 'stopped';
  const running = state === 'running' || state === 'starting';
  const busy = start.isPending || stop.isPending || updateConfig.isPending;
  const statusCopy = useMemo(() => ({
    stopped: ['Stopped', 'The bot is idle and will not read or send messages.'],
    starting: ['Starting', 'Opening a local WhatsApp Web session.'],
    running: ['Running', 'Watching approved chats. Sending is governed by your safety settings.'],
    stopping: ['Stopping', 'Finishing the current cycle safely.'],
    failed: ['Needs attention', status.data?.message ?? 'The bot reported a failure.'],
    disconnected: ['Disconnected', 'The WhatsApp session is no longer connected.'],
  } as Record<BotStatusState, [string, string]>)[state] ?? ['Unknown', 'Waiting for the local service.'], [state, status.data?.message]);

  function update<K extends keyof BotConfigInput>(key: K, value: BotConfigInput[K]) { setConfig((previous) => ({ ...previous, [key]: value })); setSaved(false); }
  function saveConfig() {
    updateConfig.mutate({ data: config }, { onSuccess: () => { setSaved(true); qc.invalidateQueries({ queryKey: getGetBotStatusQueryKey() }); toast({ title: 'Configuration saved', description: 'The next bot cycle will use these settings.' }); }, onError: () => toast({ title: 'Could not save configuration', description: 'The local service did not accept these changes.', variant: 'destructive' }) });
  }
  function startBot() {
    start.mutate(undefined, { onSuccess: (next) => { qc.setQueryData(getGetBotStatusQueryKey(), next); toast({ title: 'Bot start requested', description: 'We are bringing the local session online.' }); }, onError: () => toast({ title: 'Start failed', description: 'Check the local service and try again.', variant: 'destructive' }) });
  }
  function stopBot() {
    stop.mutate(undefined, { onSuccess: (next) => { qc.setQueryData(getGetBotStatusQueryKey(), next); toast({ title: 'Bot stopped', description: 'No messages will be processed.' }); }, onError: () => toast({ title: 'Stop failed', description: 'The local service did not respond.', variant: 'destructive' }) });
  }

  return <div className="grain min-h-dvh bg-background">
    <header className="border-b border-border/80 bg-card/70 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 lg:px-10">
        <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm"><MessageSquare size={19} strokeWidth={2.4} /></div><div><p className="font-semibold tracking-[-0.02em]">relay / local</p><p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">bot control room</p></div></div>
        <div className="flex items-center gap-3"><span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">LOCAL SERVICE</span><span data-testid="status-service" className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${health.isError ? 'border-destructive/30 bg-destructive/5 text-destructive' : 'border-primary/20 bg-primary/5 text-primary'}`}><span className={`size-1.5 rounded-full ${health.isError ? 'bg-destructive' : 'bg-primary'}`} />{health.isError ? 'Offline' : health.isLoading ? 'Checking' : 'Healthy'}</span></div>
      </div>
    </header>
    <main className="mx-auto max-w-[1440px] px-5 pb-14 pt-8 lg:px-10 lg:pt-11">
      <section className="animate-rise-in mb-8 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div><p className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-primary"><span className="h-px w-6 bg-accent" /> personal automation, with guardrails</p><h1 className="max-w-3xl text-4xl font-semibold leading-[1.02] tracking-[-0.05em] text-foreground sm:text-6xl">A quiet place to<br /><em className="font-serif font-normal text-primary">run your relay.</em></h1><p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">Configure a local WhatsApp + Gemini bot, see exactly what it is doing, and keep sending opt-in by design.</p></div>
        <div className="flex shrink-0 gap-2">{running ? <Button data-testid="button-stop-bot" onClick={stopBot} disabled={busy} variant="outline" className="h-11 gap-2 rounded-lg border-destructive/30 px-5 text-destructive hover:bg-destructive/5"><CircleStop size={16} /> Stop bot</Button> : <Button data-testid="button-start-bot" onClick={startBot} disabled={busy} className="h-11 gap-2 rounded-lg bg-primary px-5 text-primary-foreground hover:bg-primary/90">{busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} fill="currentColor" />} Start bot</Button>}</div>
      </section>
      <section className="animate-rise-in mb-6 grid gap-3 sm:grid-cols-3" style={{ animationDelay: '80ms' }}>
        <Metric icon={<Activity size={16} />} label="Bot state" value={status.isLoading ? 'Loading' : statusCopy[0]} note={status.isError ? 'Unable to reach local service' : statusCopy[1]} tone={state === 'running' ? 'green' : state === 'failed' ? 'red' : 'amber'} />
        <Metric icon={<Wifi size={16} />} label="WhatsApp session" value={status.data?.sessionExists ? 'Session found' : 'Not connected'} note={status.data?.sessionExists ? 'Local browser session is available' : 'Start the bot to open a session'} tone={status.data?.sessionExists ? 'green' : 'slate'} />
        <Metric icon={<TerminalSquare size={16} />} label="Process" value={status.data?.pid ? `PID ${status.data.pid}` : 'No process'} note={status.data?.historyLineCount ? `${status.data.historyLineCount} history lines retained` : 'No active process'} tone="slate" />
      </section>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(390px,.9fr)]">
        <section className="animate-rise-in rounded-2xl border border-card-border bg-card shadow-[var(--shadow-card)]" style={{ animationDelay: '140ms' }}>
          <div className="flex items-start justify-between border-b border-border/80 px-6 py-5"><div><div className="flex items-center gap-2"><ShieldCheck size={17} className="text-primary" /><h2 className="font-semibold tracking-[-0.02em]">Safety & behavior</h2></div><p className="mt-1 text-xs text-muted-foreground">Changes are stored locally and applied on the next start.</p></div><span className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${saved ? 'bg-primary/10 text-primary' : 'bg-accent/20 text-foreground'}`}>{saved ? 'Saved' : 'Unsaved'}</span></div>
          <div className="space-y-7 px-6 py-6">
            <div><label htmlFor="whitelist" className="mb-2 flex items-center gap-2 text-sm font-medium"><Send size={14} className="text-muted-foreground" /> Approved chats</label><Textarea data-testid="input-whitelist" id="whitelist" value={config.whitelist} onChange={(e) => update('whitelist', e.target.value)} placeholder="e.g. Home, Project group, +1 415" className="min-h-[88px] resize-none bg-background/60 text-sm leading-6" /><p className="mt-2 flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground"><AlertCircle size={13} className="mt-0.5 shrink-0 text-accent" />Only these chat names or phone fragments can be considered. Leave empty to listen to all chats.</p></div>
            <div className="grid gap-3 sm:grid-cols-2"><ToggleRow data-testid="switch-dry-run" label="Dry run" description="Preview replies without sending" checked={config.dryRun} onCheckedChange={(value) => update('dryRun', value)} accent /><ToggleRow data-testid="switch-headless" label="Headless browser" description="Keep the local window hidden" checked={config.headless} onCheckedChange={(value) => update('headless', value)} /></div>
            <div className="grid gap-5 sm:grid-cols-2"><Field label="Poll interval" suffix="seconds"><Input data-testid="input-poll-seconds" type="number" min={1} max={30} value={config.pollSeconds} onChange={(e) => update('pollSeconds', Math.min(30, Math.max(1, Number(e.target.value) || 1)))} className="bg-background/60 font-mono" /></Field><Field label="History file"><Input data-testid="input-history-file" value={serverConfig.historyFile} readOnly className="bg-muted/50 font-mono text-muted-foreground" /></Field></div>
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-primary/15 bg-primary/5 p-4 sm:flex-row sm:items-center"><div className="flex gap-3"><div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><ShieldCheck size={16} /></div><div><p className="text-sm font-medium">Sending is opt-in</p><p className="mt-0.5 max-w-md text-xs leading-5 text-muted-foreground">Dry run is on by default. Turn it off only when you are ready for Gemini replies to be sent.</p></div></div><Button data-testid="button-save-config" onClick={saveConfig} disabled={saved || busy} variant="outline" className="h-9 gap-2 border-primary/25 bg-card px-3 text-xs text-primary hover:bg-primary/10"><Save size={14} /> Save settings</Button></div>
          </div>
        </section>
        <LogsPanel logs={logs.data?.lines ?? []} loading={logs.isLoading} error={Boolean(logs.isError)} onRetry={() => logs.refetch()} />
      </div>
      <footer className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-5 text-[11px] text-muted-foreground"><span className="flex items-center gap-2"><Clock3 size={13} /> Polling status every 3 seconds</span><span className="flex items-center gap-2 font-mono"><span className="size-1.5 rounded-full bg-primary" /> local-only control plane</span></footer>
    </main>
  </div>;
}

function Metric({ icon, label, value, note, tone }: { icon: ReactNode; label: string; value: string; note: string; tone: 'green' | 'amber' | 'red' | 'slate' }) {
  const colors = { green: 'bg-primary/10 text-primary', amber: 'bg-accent/20 text-foreground', red: 'bg-destructive/10 text-destructive', slate: 'bg-muted text-muted-foreground' };
  return <div data-testid={`metric-${label.toLowerCase().replaceAll(' ', '-')}`} className="rounded-xl border border-border/80 bg-card p-4 shadow-[var(--shadow-card)]"><div className="mb-3 flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">{label}</span><span className={`grid size-7 place-items-center rounded-lg ${colors[tone]}`}>{icon}</span></div><p className="text-lg font-semibold tracking-[-.03em]">{value}</p><p className="mt-1 truncate text-xs text-muted-foreground">{note}</p></div>;
}

function ToggleRow({ label, description, checked, onCheckedChange, accent, 'data-testid': testId }: { label: string; description: string; checked: boolean; onCheckedChange: (v: boolean) => void; accent?: boolean; 'data-testid': string }) {
  return <div className={`flex items-center justify-between gap-3 rounded-xl border p-4 transition-colors ${checked && accent ? 'border-primary/25 bg-primary/5' : 'border-border/80 bg-background/40'}`}><div><p className="text-sm font-medium">{label}</p><p className="mt-1 text-[11px] text-muted-foreground">{description}</p></div><Switch data-testid={testId} checked={checked} onCheckedChange={onCheckedChange} /></div>;
}

function Field({ label, suffix, children }: { label: string; suffix?: string; children: ReactNode }) { return <label className="block"><span className="mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground"><span>{label}</span>{suffix && <span className="font-mono text-[10px]">{suffix}</span>}</span>{children}</label>; }

function LogsPanel({ logs, loading, error, onRetry }: { logs: string[]; loading: boolean; error: boolean; onRetry: () => void }) {
  return <section className="animate-rise-in flex min-h-[480px] flex-col overflow-hidden rounded-2xl border border-card-border bg-[#183233] text-[#e5e5d8] shadow-[0_12px_35px_rgba(24,50,51,.12)]" style={{ animationDelay: '200ms' }}><div className="flex items-center justify-between border-b border-white/10 px-5 py-5"><div><div className="flex items-center gap-2"><div className="relative grid size-6 place-items-center rounded-md bg-[#d6a75c]/15 text-[#e4bd73]"><TerminalSquare size={14} /><span className="absolute inset-0 animate-pulse-ring rounded-md border border-[#d6a75c]/50" /></div><h2 className="font-semibold tracking-[-0.02em]">Live activity</h2></div><p className="mt-1 text-xs text-[#9ab0ad]">Most recent events from the local process</p></div><button data-testid="button-refresh-logs" onClick={onRetry} className="grid size-8 place-items-center rounded-lg text-[#9ab0ad] transition-colors hover:bg-white/10 hover:text-[#e5e5d8]" title="Refresh logs"><RefreshCw size={15} /></button></div><div data-testid="log-output" className="flex-1 overflow-auto px-5 py-5 font-mono text-[11px] leading-6">{loading ? <div className="space-y-3">{[1,2,3,4,5,6].map((line) => <div key={line} className="skeleton h-3 rounded bg-white/10" style={{ width: `${50 + line * 7}%` }} />)}</div> : error ? <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center"><WifiOff size={25} className="mb-3 text-[#d6a75c]" /><p className="text-sm text-[#e5e5d8]">Activity is temporarily unavailable</p><button data-testid="button-retry-logs" onClick={onRetry} className="mt-4 flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-[#b8cbca] hover:bg-white/10"><RotateCcw size={13} /> Try again</button></div> : logs.length === 0 ? <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center"><div className="mb-4 grid size-12 place-items-center rounded-2xl bg-white/5 text-[#9ab0ad]"><Activity size={20} /></div><p className="text-sm text-[#e5e5d8]">No events yet</p><p className="mt-1 max-w-[210px] text-xs leading-5 text-[#829a97]">Start the bot to see its local activity appear here.</p></div> : <div className="space-y-1">{logs.slice(-100).map((line, index) => <div data-testid={`log-line-${index}`} key={`${line}-${index}`} className="flex gap-3 rounded px-2 py-1.5 transition-colors hover:bg-white/5"><span className="select-none text-[#718d89]">{String(index + 1).padStart(2, '0')}</span><span className="break-all text-[#c9d5c9]">{line}</span></div>)}</div>}</div><div className="flex items-center gap-2 border-t border-white/10 px-5 py-3 text-[10px] uppercase tracking-[.15em] text-[#829a97]"><span className="size-1.5 rounded-full bg-[#d6a75c]" /> streaming local logs</div></section>;
}

export default App;
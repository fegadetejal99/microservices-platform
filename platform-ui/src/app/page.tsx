'use client';

import { useCallback, useEffect, useState } from 'react';
import WebSocketListener from '@/components/WebSocketListener';

type HealthState = 'checking' | 'up' | 'down';

interface TaskItem {
  id: string;
  title: string;
  status: string;
  createdBy: string;
  traceId?: string;
  message?: string;
  updatedAt: string;
}

interface TraceEntry {
  method: string;
  path: string;
  status: number | string;
  traceId: string;
  ms: number;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8081';

function makeTraceId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function Home() {
  // Auth state (JWT issued by auth-service)
  const [username, setUsername] = useState('demo');
  const [password, setPassword] = useState('demo');
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState('');

  // Task state (task-service + worker-service + Redis -> websocket-service)
  const [taskTitle, setTaskTitle] = useState('Generate monthly report');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [taskError, setTaskError] = useState('');

  // Platform observability & legacy WebSocket demo state
  const [health, setHealth] = useState<Record<string, HealthState>>({
    'gateway-service': 'checking',
    'auth-service': 'checking',
    'task-service': 'checking',
    'websocket-service': 'checking',
  });
  const [traces, setTraces] = useState<TraceEntry[]>([]);
  const [legacyResponse, setLegacyResponse] = useState<string | null>(null);

  const recordTrace = useCallback(
    (method: string, path: string, status: number | string, traceId: string, ms: number) => {
      setTraces((prev) => [{ method, path, status, traceId, ms }, ...prev].slice(0, 12));
    },
    []
  );

  const tracedFetch = useCallback(
    async (path: string, options: RequestInit = {}, authToken?: string | null) => {
      const traceId = makeTraceId();
      const headers = new Headers(options.headers || {});
      headers.set('X-Trace-Id', traceId);
      if (authToken) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      const start = performance.now();
      try {
        const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
        const ms = Math.round(performance.now() - start);
        const serverTrace = res.headers.get('X-Trace-Id') || traceId;
        recordTrace(options.method || 'GET', path, res.status, serverTrace, ms);
        return res;
      } catch (err) {
        const ms = Math.round(performance.now() - start);
        recordTrace(options.method || 'GET', path, 'ERR', traceId, ms);
        throw err;
      }
    },
    [recordTrace]
  );

  const checkHealth = useCallback(async () => {
    const checks: Array<[string, string]> = [
      ['gateway-service', '/actuator/health'],
      ['auth-service', '/api/auth/health'],
      ['task-service', '/api/tasks/health'],
      ['websocket-service', '/api/websocket/health'],
    ];
    const results: Record<string, HealthState> = {};
    await Promise.all(
      checks.map(async ([name, path]) => {
        try {
          const res = await fetch(`${API_BASE_URL}${path}`);
          results[name] = res.ok ? 'up' : 'down';
        } catch {
          results[name] = 'down';
        }
      })
    );
    setHealth(results);
  }, []);

  const loadTasks = useCallback(
    async (activeToken: string) => {
      setTaskError('');
      try {
        const res = await tracedFetch('/api/tasks', {}, activeToken);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setTaskError(body.error || body.message || `HTTP ${res.status}`);
          return;
        }
        const data: TaskItem[] = await res.json();
        setTasks(data);
      } catch {
        setTaskError('Unable to reach gateway-service.');
      }
    },
    [tracedFetch]
  );

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMessage('');
    try {
      const res = await tracedFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthMessage(body.error || `Login failed (${res.status})`);
        return;
      }
      setToken(body.token);
      setCurrentUser(body.user?.username || username);
      setAuthMessage('Signed in! JWT will be sent on protected /api/tasks requests.');
      await loadTasks(body.token);
    } catch {
      setAuthMessage('Could not reach auth-service through gateway.');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentUser(null);
    setTasks([]);
    setAuthMessage('Signed out.');
  };

  const createTask = async (title: string) => {
    setTaskError('');
    try {
      const res = await tracedFetch(
        '/api/tasks',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title }),
        },
        token
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTaskError(body.error || body.message || `HTTP ${res.status}`);
        return;
      }
      setTasks((prev) => [body, ...prev.filter((t) => t.id !== body.id)]);
    } catch {
      setTaskError('Network error while creating task.');
    }
  };

  const handleTaskEvent = useCallback((rawPayload: string) => {
    try {
      const event = JSON.parse(rawPayload);
      const id = event.taskId;
      if (!id) return;
      setTasks((prev) => {
        const exists = prev.some((t) => t.id === id);
        if (!exists) {
          return [
            {
              id,
              title: event.title || '',
              status: event.status,
              createdBy: event.createdBy || 'unknown',
              traceId: event.traceId,
              message: event.message,
              updatedAt: event.updatedAt || new Date().toISOString(),
            },
            ...prev,
          ];
        }
        return prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: event.status,
                message: event.message,
                updatedAt: event.updatedAt || t.updatedAt,
              }
            : t
        );
      });
    } catch {
      // Ignore non-JSON payloads
    }
  }, []);

  const callLegacyEndpoint = async (endpoint: string) => {
    try {
      const res = await tracedFetch(`/api/${endpoint}`);
      setLegacyResponse(await res.text());
    } catch {
      setLegacyResponse('<p style="color:red;">Error calling websocket-service</p>');
    }
  };

  const badgeColor = (status: string) => {
    if (status === 'DONE' || status === 'up') return '#16a34a';
    if (status === 'RUNNING' || status === 'checking') return '#ca8a04';
    if (status === 'QUEUED') return '#2563eb';
    return '#dc2626';
  };

  return (
    <main style={styles.page}>
      <WebSocketListener
        topic="/topic/tasks"
        onMessage={handleTaskEvent}
        socketPath={`${API_BASE_URL}/proxy/ws/websocket-endpoint`}
      />

      <header style={styles.header}>
        <div>
          <h1 style={styles.title}>Microservices Platform Dashboard</h1>
          <p style={styles.subtitle}>
            All requests go through <code>gateway-service</code> ({API_BASE_URL}) with JWT auth,
            rate limiting, circuit breakers, and <code>X-Trace-Id</code> propagation.
          </p>
        </div>
        <div style={styles.links}>
          <a href={`${API_BASE_URL}/swagger-ui.html`} target="_blank" rel="noreferrer" style={styles.link}>
            Swagger UI
          </a>
          <a href="http://localhost:9090" target="_blank" rel="noreferrer" style={styles.link}>
            Prometheus
          </a>
          <a href="http://localhost:3001" target="_blank" rel="noreferrer" style={styles.link}>
            Grafana
          </a>
        </div>
      </header>

      {/* 1. Service Health */}
      <section style={styles.card}>
        <div style={styles.rowBetween}>
          <h2 style={styles.cardTitle}>1. Service Health</h2>
          <button onClick={checkHealth} style={styles.secondaryBtn}>
            Refresh
          </button>
        </div>
        <div style={styles.healthRow}>
          {Object.entries(health).map(([name, state]) => (
            <span
              key={name}
              style={{ ...styles.pill, backgroundColor: badgeColor(state) }}
            >
              {name}: {state.toUpperCase()}
            </span>
          ))}
        </div>
      </section>

      <div style={styles.grid}>
        {/* 2. Centralized Auth */}
        <section style={styles.card}>
          <h2 style={styles.cardTitle}>2. Centralized Login (auth-service)</h2>
          {token ? (
            <div>
              <p style={styles.text}>
                Signed in as <strong>{currentUser}</strong> (Bearer JWT active).
              </p>
              <button onClick={handleLogout} style={{ ...styles.button, backgroundColor: '#dc2626' }}>
                Sign Out
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} style={styles.form}>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                style={styles.input}
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                style={styles.input}
              />
              <button type="submit" style={{ ...styles.button, backgroundColor: '#2563eb' }}>
                Sign In (demo / demo)
              </button>
            </form>
          )}
          {authMessage && <p style={styles.hint}>{authMessage}</p>}
        </section>

        {/* 3. Create Task */}
        <section style={styles.card}>
          <h2 style={styles.cardTitle}>3. Async Tasks (task-service → worker → WebSocket)</h2>
          <div style={styles.form}>
            <input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Task title"
              style={styles.input}
            />
            <div style={styles.btnRow}>
              <button
                onClick={() => createTask(taskTitle)}
                style={{ ...styles.button, backgroundColor: '#16a34a' }}
              >
                Create Task
              </button>
              <button
                onClick={() => createTask('Process order (fail)')}
                style={{ ...styles.button, backgroundColor: '#ea580c' }}
              >
                Demo Failure
              </button>
              {token && (
                <button onClick={() => loadTasks(token)} style={styles.secondaryBtn}>
                  Reload
                </button>
              )}
            </div>
          </div>
          {taskError && <p style={{ ...styles.hint, color: '#dc2626' }}>{taskError}</p>}
          <p style={styles.hint}>
            Try clicking <strong>Create Task</strong> before signing in to see the gateway return{' '}
            <code>401 Unauthorized</code>.
          </p>
        </section>
      </div>

      {/* 4. Task List */}
      <section style={styles.card}>
        <h2 style={styles.cardTitle}>Live Task Updates (/topic/tasks)</h2>
        {tasks.length === 0 ? (
          <p style={styles.hint}>No tasks yet. Sign in and create one to watch live status updates.</p>
        ) : (
          <div style={styles.taskList}>
            {tasks.map((task) => (
              <div key={task.id} style={styles.taskRow}>
                <div>
                  <strong>{task.title}</strong>
                  <div style={styles.meta}>
                    by {task.createdBy} · trace: <code>{task.traceId?.slice(0, 8) || '-'}</code>
                  </div>
                  {task.message && <div style={styles.meta}>{task.message}</div>}
                </div>
                <span style={{ ...styles.pill, backgroundColor: badgeColor(task.status) }}>
                  {task.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Trace Log + WebSocket Direct Test */}
      <div style={styles.grid}>
        <section style={styles.card}>
          <h2 style={styles.cardTitle}>Recent Request Traces (X-Trace-Id)</h2>
          {traces.length === 0 ? (
            <p style={styles.hint}>API calls made from this UI will appear here.</p>
          ) : (
            <div style={styles.traceList}>
              {traces.map((t, i) => (
                <div key={`${t.traceId}-${i}`} style={styles.traceRow}>
                  <code>{t.method}</code> <span>{t.path}</span> → <strong>{t.status}</strong> ({t.ms}ms)
                  <span style={styles.meta}> trace: {t.traceId.slice(0, 8)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section style={styles.card}>
          <h2 style={styles.cardTitle}>Direct WebSocket Service Check</h2>
          <div style={styles.btnRow}>
            <button
              onClick={() => callLegacyEndpoint('websocket')}
              style={{ ...styles.button, backgroundColor: '#2563eb' }}
            >
              Call Hello World
            </button>
            <button
              onClick={() => callLegacyEndpoint('websocket/health')}
              style={{ ...styles.button, backgroundColor: '#16a34a' }}
            >
              Call WS Health
            </button>
          </div>
          {legacyResponse && (
            <div
              style={styles.legacyBox}
              dangerouslySetInnerHTML={{ __html: legacyResponse }}
            />
          )}
        </section>
      </div>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    backgroundColor: '#f3f4f6',
    color: '#111827',
    padding: '28px',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    maxWidth: '1100px',
    margin: '0 auto',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '16px',
    flexWrap: 'wrap',
    marginBottom: '20px',
  },
  title: { fontSize: '28px', fontWeight: 700, margin: 0 },
  subtitle: { fontSize: '14px', color: '#4b5563', marginTop: '6px' },
  links: { display: 'flex', gap: '10px', flexWrap: 'wrap' },
  link: {
    fontSize: '13px',
    padding: '6px 12px',
    borderRadius: '6px',
    backgroundColor: '#111827',
    color: '#fff',
    textDecoration: 'none',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '16px',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: '10px',
    padding: '18px',
    marginBottom: '16px',
    boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
  },
  cardTitle: { fontSize: '16px', fontWeight: 700, margin: '0 0 12px 0' },
  rowBetween: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  healthRow: { display: 'flex', gap: '10px', flexWrap: 'wrap' },
  pill: {
    color: '#fff',
    padding: '4px 10px',
    borderRadius: '999px',
    fontSize: '12px',
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
  form: { display: 'flex', flexDirection: 'column', gap: '10px' },
  input: {
    padding: '9px 12px',
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    fontSize: '14px',
  },
  btnRow: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  button: {
    padding: '9px 14px',
    borderRadius: '6px',
    color: '#fff',
    border: 'none',
    fontWeight: 600,
    cursor: 'pointer',
    fontSize: '13px',
  },
  secondaryBtn: {
    padding: '7px 12px',
    borderRadius: '6px',
    backgroundColor: '#e5e7eb',
    color: '#111827',
    border: 'none',
    fontWeight: 600,
    cursor: 'pointer',
    fontSize: '13px',
  },
  text: { fontSize: '14px', marginBottom: '10px' },
  hint: { fontSize: '13px', color: '#6b7280', marginTop: '8px' },
  taskList: { display: 'flex', flexDirection: 'column', gap: '10px' },
  taskRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '12px',
    padding: '10px 12px',
    borderRadius: '8px',
    backgroundColor: '#f9fafb',
    border: '1px solid #e5e7eb',
  },
  meta: { fontSize: '12px', color: '#6b7280', marginTop: '2px' },
  traceList: { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' },
  traceRow: {
    padding: '6px 8px',
    borderRadius: '6px',
    backgroundColor: '#f9fafb',
    border: '1px solid #e5e7eb',
  },
  legacyBox: {
    marginTop: '12px',
    padding: '10px',
    borderRadius: '6px',
    backgroundColor: '#f9fafb',
    border: '1px solid #e5e7eb',
  },
};

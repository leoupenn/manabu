export default function TestPage() {
  return (
    <div style={{ padding: '2rem', fontFamily: 'system-ui' }}>
      <h1>Next.js is Working!</h1>
      <p>If you can see this, Next.js is rendering correctly.</p>
      <p>Time: {new Date().toISOString()}</p>
    </div>
  );
}


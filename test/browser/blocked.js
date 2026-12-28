// The browser refuses localStorage altogether.
const checks = [];
const app = window.__app;
app.submitAnswer(app.session.expected, 500);
const warning = document.getElementById('storage-warning');
checks.push({ name: 'without storage the trainer runs and says so',
              ok: !warning.hidden && warning.textContent !== '',
              detail: warning.textContent });
return { checks };

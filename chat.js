(() => {
  const widget = document.getElementById('chat-widget');
  const toggle = document.getElementById('chat-toggle');
  const closeBtn = document.getElementById('chat-close');
  const panel = document.getElementById('chat-panel');
  const messagesEl = document.getElementById('chat-messages');
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const sendBtn = document.getElementById('chat-send');

  const history = [];
  let isStreaming = false;

  function setOpen(open) {
    widget.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    panel.setAttribute('aria-hidden', String(!open));
    if (open) input.focus();
  }

  toggle.addEventListener('click', () => {
    setOpen(!widget.classList.contains('open'));
  });
  closeBtn.addEventListener('click', () => setOpen(false));

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addMessage(role, text) {
    const el = document.createElement('div');
    el.className = `chat-msg chat-msg-${role}`;
    const p = document.createElement('p');
    p.textContent = text;
    el.appendChild(p);
    messagesEl.appendChild(el);
    scrollToBottom();
    return el;
  }

  function autoResize() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }
  input.addEventListener('input', autoResize);

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  async function sendMessage(text) {
    isStreaming = true;
    sendBtn.disabled = true;

    history.push({ role: 'user', content: text });
    addMessage('user', text);

    const assistantEl = addMessage('assistant', '');
    const assistantP = assistantEl.querySelector('p');
    let assistantText = '';

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Request failed');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();
          if (payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload);
            if (parsed.text) {
              assistantText += parsed.text;
              assistantP.textContent = assistantText;
              scrollToBottom();
            }
          } catch {
            // ignore malformed chunks
          }
        }
      }

      if (!assistantText) {
        assistantP.textContent = "Sorry, I couldn't generate a response. Please try again.";
      } else {
        history.push({ role: 'assistant', content: assistantText });
      }
    } catch (error) {
      assistantEl.classList.remove('chat-msg-assistant');
      assistantEl.classList.add('chat-msg-error');
      assistantP.textContent = 'Something went wrong reaching the assistant. Please try again.';
    } finally {
      isStreaming = false;
      sendBtn.disabled = false;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isStreaming) return;

    const text = input.value.trim();
    if (!text) return;

    input.value = '';
    autoResize();
    sendMessage(text);
  });
})();

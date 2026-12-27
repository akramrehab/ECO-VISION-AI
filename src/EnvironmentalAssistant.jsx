import React, { useEffect, useRef, useState } from 'react';
import { Bot, LoaderCircle, MapPin, Send, Layers3 } from 'lucide-react';

const COPY = {
  en: {
    eyebrow: 'OPENAI · ENVIRONMENTAL ANALYSIS',
    title: 'Environmental AI assistant',
    description: 'When you ask, selected coordinates and loaded context are sent to OpenAI. Answers use only that context.',
    placeholder: 'Ask about the available measurements or charts…',
    send: 'Ask',
    waiting: 'Analyzing…',
    location: 'Go to',
    layer: 'Set layer',
    error: 'The assistant could not answer. Check the API server and configuration.',
    empty: 'No assistant response was returned.'
  },
  fr: {
    eyebrow: 'OPENAI · ANALYSE ENVIRONNEMENTALE',
    title: 'Assistant IA environnemental',
    description: 'Votre question envoie à OpenAI les coordonnées sélectionnées et le contexte chargé. Les réponses restent limitées à ces données.',
    placeholder: 'Interrogez les mesures ou graphiques disponibles…',
    send: 'Demander',
    waiting: 'Analyse…',
    location: 'Aller à',
    layer: 'Calque',
    error: 'L’assistant ne peut pas répondre. Vérifiez le serveur API et sa configuration.',
    empty: 'Aucune réponse de l’assistant n’a été reçue.'
  },
  ar: {
    eyebrow: 'OPENAI · التحليل البيئي',
    title: 'المساعد البيئي الذكي',
    description: 'عند السؤال، تُرسل الإحداثيات المحددة والسياق المحمّل إلى OpenAI. تعتمد الإجابات على هذا السياق فقط.',
    placeholder: 'اسأل عن القياسات أو الرسوم البيانية المتاحة…',
    send: 'إرسال',
    waiting: 'جارٍ التحليل…',
    location: 'الانتقال إلى',
    layer: 'الطبقة',
    error: 'تعذر على المساعد الإجابة. تحقق من خادم API وإعداده.',
    empty: 'لم يتم استلام إجابة من المساعد.'
  }
};

const LAYER_NAMES = {
  airQuality: 'air quality',
  rainfall: 'rainfall',
  temperature: 'temperature',
  wind: 'wind',
  vegetation: 'vegetation',
  soil: 'soil',
  elevation: 'elevation',
  slope: 'slope',
  water: 'water',
  landUse: 'land use',
  urban: 'urban'
};

function validAction(action) {
  if (action?.type === 'navigate') {
    return Number.isFinite(action.latitude) &&
      action.latitude >= -90 &&
      action.latitude <= 90 &&
      Number.isFinite(action.longitude) &&
      action.longitude >= -180 &&
      action.longitude <= 180 &&
      typeof action.label === 'string';
  }
  return action?.type === 'set_layer' &&
    Object.hasOwn(LAYER_NAMES, action.layer) &&
    typeof action.enabled === 'boolean';
}

export default function EnvironmentalAssistant({
  context,
  language,
  onNavigate,
  onLayerChange
}) {
  const text = COPY[language] || COPY.en;
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestController = useRef(null);

  useEffect(() => () => requestController.current?.abort(), []);

  const ask = async (event) => {
    event.preventDefault();
    const message = question.trim();
    if (!message || loading) return;
    setLoading(true);
    setError('');
    setQuestion('');
    const history = messages
      .filter((item) => item.role === 'user' || item.role === 'assistant')
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));
    const controller = new AbortController();
    requestController.current = controller;
    setMessages((current) => [...current, { role: 'user', content: message }]);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, language, context, conversation: history }),
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || text.error);
      }
      if (typeof result.answer !== 'string' || !Array.isArray(result.actions)) {
        throw new Error(text.empty);
      }
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: result.answer,
          actions: result.actions.filter(validAction)
        }
      ]);
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message || text.error);
    } finally {
      if (requestController.current === controller) {
        requestController.current = null;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
  };

  const runAction = (action) => {
    if (!validAction(action)) return;
    if (action.type === 'navigate') {
      onNavigate({
        latitude: action.latitude,
        longitude: action.longitude,
        label: action.label,
        source: 'assistant',
        accuracy: null
      });
      return;
    }
    onLayerChange(action.layer, action.enabled);
  };

  return (
    <section className="environmental-assistant" aria-labelledby="environmental-assistant-title">
      <header className="assistant-heading">
        <span className="assistant-icon"><Bot size={18} /></span>
        <div>
          <span className="eyebrow">{text.eyebrow}</span>
          <h2 id="environmental-assistant-title">{text.title}</h2>
          <p>{text.description}</p>
        </div>
      </header>

      <div className="assistant-messages" aria-live="polite">
        {messages.map((item, index) => (
          <article className={`assistant-message ${item.role}`} key={`${item.role}-${index}`}>
            <strong>{item.role === 'user' ? 'You' : 'ECO VISION AI'}</strong>
            <p>{item.content}</p>
            {item.actions?.length > 0 && (
              <div className="assistant-actions">
                {item.actions.map((action, actionIndex) => (
                  <button
                    type="button"
                    key={`${action.type}-${actionIndex}`}
                    onClick={() => runAction(action)}
                  >
                    {action.type === 'navigate'
                      ? <><MapPin size={13} /> {text.location} {action.label}</>
                      : <><Layers3 size={13} /> {text.layer}: {LAYER_NAMES[action.layer]} · {action.enabled ? 'on' : 'off'}</>}
                  </button>
                ))}
              </div>
            )}
          </article>
        ))}
        {loading && (
          <p className="assistant-loading"><LoaderCircle size={14} className="spinning" />{text.waiting}</p>
        )}
        {error && <p className="assistant-error" role="alert">{error}</p>}
      </div>

      <form className="assistant-form" onSubmit={ask}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={3000}
          placeholder={text.placeholder}
          aria-label={text.placeholder}
          disabled={loading}
        />
        <button type="submit" disabled={loading || !question.trim()}>
          {loading ? <LoaderCircle size={15} className="spinning" /> : <Send size={15} />}
          {loading ? text.waiting : text.send}
        </button>
      </form>
    </section>
  );
}

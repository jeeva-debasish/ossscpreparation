exports.handler = async function (event) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod === 'GET') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        status: 'OK',
        keyConfigured: !!process.env.GEMINI_API_KEY || !!process.env.GOOGLE_API_KEY,
        message: 'Gemini API is live! Use https://ltexam.netlify.app (Coach / Capture Q / AI Questions) to run prompts.'
      })
    };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'GEMINI_API_KEY is not set in Netlify Environment Variables.' })
    };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const prompt = (body.prompt || '').trim();
    if (!prompt) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'Missing prompt' }) };
    }

    const parts = [{ text: prompt }];
    if (body.imageBase64 && body.mimeType) {
      parts.push({
        inlineData: {
          mimeType: body.mimeType,
          data: body.imageBase64
        }
      });
    }

    const models = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
    let lastStatus = 500;
    let lastErrText = 'Gemini API error';

    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }]
        })
      });

      if (resp.ok) {
        const data = await resp.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return { statusCode: 200, headers, body: JSON.stringify({ text, model }) };
      }

      lastStatus = resp.status;
      lastErrText = await resp.text();
      if (resp.status !== 404) break;
    }

    return { statusCode: lastStatus, headers, body: JSON.stringify({ error: lastErrText }) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message || 'Server error' }) };
  }
};

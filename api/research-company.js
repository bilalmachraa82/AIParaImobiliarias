// /api/research-company.js
// Pesquisa informação sobre uma empresa em tempo real usando Firecrawl
// Usado pela Lia (ElevenLabs) para investigar o negócio do lead durante chamada outbound

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const FIRECRAWL_API_KEY = process.env.FIRECRAWL_API_KEY;
  if (!FIRECRAWL_API_KEY) {
    return res.status(500).json({ error: 'Firecrawl API key not configured' });
  }

  try {
    const { company_name, company_domain } = req.body || {};

    if (!company_name && !company_domain) {
      return res.status(400).json({
        error: 'Preciso do nome ou domínio da empresa',
        message: 'Podes dizer-me o nome da empresa ou o website?'
      });
    }

    // Estratégia: se temos domínio, scrape directo. Se só nome, search primeiro.
    let companyInfo;

    if (company_domain) {
      // Scrape directo do website
      companyInfo = await scrapeWebsite(FIRECRAWL_API_KEY, company_domain);
    } else {
      // Search pelo nome da empresa + scrape do primeiro resultado
      companyInfo = await searchAndScrape(FIRECRAWL_API_KEY, company_name);
    }

    // Formatar resposta para o agente de voz (concisa, em PT)
    const voiceResponse = formatForVoice(companyInfo, company_name || company_domain);

    return res.status(200).json({
      success: true,
      company: companyInfo,
      voice_summary: voiceResponse,
      message: voiceResponse
    });

  } catch (err) {
    console.error('Research error:', err.message);
    return res.status(200).json({
      success: false,
      company: null,
      voice_summary: `Não consegui encontrar informação detalhada sobre essa empresa neste momento. Podes contar-me mais sobre o que fazem?`,
      message: `Não consegui encontrar informação detalhada. Vou perguntar directamente ao lead.`
    });
  }
}

// --- Firecrawl Search + Scrape ---

async function searchAndScrape(apiKey, companyName) {
  // 1. Search na web pelo nome da empresa
  const searchResp = await fetch('https://api.firecrawl.dev/v1/search', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      query: `${companyName} empresa site oficial`,
      limit: 3,
      lang: 'pt',
      country: 'pt',
      scrapeOptions: {
        formats: ['markdown'],
        onlyMainContent: true
      }
    })
  });

  if (!searchResp.ok) {
    const errText = await searchResp.text();
    throw new Error(`Firecrawl search failed: ${searchResp.status} - ${errText}`);
  }

  const searchData = await searchResp.json();

  if (!searchData.data || searchData.data.length === 0) {
    return {
      name: companyName,
      found: false,
      summary: 'Empresa não encontrada na pesquisa web'
    };
  }

  // Extrair info dos resultados de search
  const results = searchData.data;
  const mainResult = results[0];

  // Extrair informação útil do conteúdo
  const allContent = results
    .map(r => r.markdown || r.description || '')
    .join('\n\n')
    .substring(0, 4000); // Limitar para não sobrecarregar

  return parseCompanyInfo(companyName, mainResult.url, allContent, results);
}

async function scrapeWebsite(apiKey, domain) {
  // Normalizar domínio
  const url = domain.startsWith('http') ? domain : `https://${domain}`;

  const scrapeResp = await fetch('https://api.firecrawl.dev/v1/scrape', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      url: url,
      formats: ['markdown'],
      onlyMainContent: true,
      timeout: 10000
    })
  });

  if (!scrapeResp.ok) {
    throw new Error(`Firecrawl scrape failed: ${scrapeResp.status}`);
  }

  const scrapeData = await scrapeResp.json();
  const content = scrapeData.data?.markdown || '';
  const metadata = scrapeData.data?.metadata || {};

  return parseCompanyInfo(
    metadata.title || domain,
    url,
    content.substring(0, 4000),
    [{ url, title: metadata.title, description: metadata.description }]
  );
}

// --- Parsing & Analysis ---

function parseCompanyInfo(name, url, content, searchResults) {
  // Extrair sector/indústria do conteúdo
  const sectors = detectSector(content);

  // Extrair serviços/produtos
  const services = extractKeyPhrases(content);

  // Detectar dimensão
  const sizeHints = detectCompanySize(content);

  // Detectar presença digital
  const digitalPresence = analyzeDigitalPresence(searchResults);

  // Identificar oportunidades de IA
  const aiOpportunities = identifyAIOpportunities(content, sectors);

  return {
    name: name,
    found: true,
    website: url,
    sector: sectors,
    services_summary: services,
    size_estimate: sizeHints,
    digital_presence: digitalPresence,
    ai_opportunities: aiOpportunities,
    raw_excerpt: content.substring(0, 500)
  };
}

function detectSector(content) {
  const lowerContent = content.toLowerCase();
  const sectorKeywords = {
    'imobiliário': ['imobiliári', 'imóve', 'propriedad', 'apartamento', 'moradia', 'arrendamento', 'real estate'],
    'saúde': ['saúde', 'clínic', 'médic', 'hospital', 'farmácia', 'paciente', 'health'],
    'tecnologia': ['software', 'tecnolog', 'develop', 'programaç', 'app', 'digital', 'tech', 'saas'],
    'educação': ['educaç', 'escola', 'formaç', 'curso', 'ensino', 'universidade'],
    'restauração': ['restauran', 'hotel', 'turismo', 'hospedag', 'gastronom', 'catering'],
    'serviços financeiros': ['financ', 'banco', 'seguro', 'investiment', 'crédito', 'contabilid'],
    'construção': ['construç', 'obra', 'engenhari', 'arquitect', 'projeto'],
    'retalho': ['loja', 'comércio', 'venda', 'retail', 'ecommerce', 'e-commerce'],
    'gestão de condomínios': ['condominí', 'condomín', 'gestão de edifíc', 'administração de'],
    'advocacia': ['advogad', 'jurídi', 'direito', 'legal', 'escritório de'],
    'consultoria': ['consultor', 'consulting', 'assessor'],
    'marketing': ['marketing', 'publicidad', 'comunicação', 'agência', 'branding'],
    'logística': ['logístic', 'transporte', 'entrega', 'distribuiç', 'supply chain'],
    'indústria': ['fábric', 'produç', 'manufactur', 'industrial']
  };

  const detected = [];
  for (const [sector, keywords] of Object.entries(sectorKeywords)) {
    if (keywords.some(kw => lowerContent.includes(kw))) {
      detected.push(sector);
    }
  }

  return detected.length > 0 ? detected.join(', ') : 'sector não identificado';
}

function extractKeyPhrases(content) {
  // Extrair as primeiras frases relevantes como resumo dos serviços
  const sentences = content
    .replace(/[#*\[\]()]/g, '')
    .split(/[.!?]\s/)
    .filter(s => s.length > 20 && s.length < 200)
    .slice(0, 3);

  return sentences.length > 0
    ? sentences.join('. ') + '.'
    : 'Não foi possível extrair descrição dos serviços.';
}

function detectCompanySize(content) {
  const lowerContent = content.toLowerCase();

  if (lowerContent.match(/\b(\d{3,})\s*(colaborador|funcionário|empregado|employee|team member)/)) {
    const match = lowerContent.match(/\b(\d{3,})\s*(colaborador|funcionário|empregado|employee|team member)/);
    return `~${match[1]} colaboradores`;
  }

  // Indicadores indirectos
  if (lowerContent.includes('multinacional') || lowerContent.includes('global') || lowerContent.includes('international')) {
    return 'grande empresa (multinacional)';
  }
  if (lowerContent.includes('pme') || lowerContent.includes('pequena') || lowerContent.includes('startup')) {
    return 'PME / startup';
  }

  return 'dimensão não determinada';
}

function analyzeDigitalPresence(searchResults) {
  const urls = searchResults.map(r => r.url || '').join(' ').toLowerCase();
  const presence = [];

  if (urls.includes('linkedin')) presence.push('LinkedIn');
  if (urls.includes('facebook')) presence.push('Facebook');
  if (urls.includes('instagram')) presence.push('Instagram');

  const hasWebsite = searchResults.some(r => {
    const url = (r.url || '').toLowerCase();
    return !url.includes('linkedin') && !url.includes('facebook') && !url.includes('instagram')
      && !url.includes('google') && !url.includes('yelp');
  });

  if (hasWebsite) presence.unshift('Website próprio');

  return presence.length > 0 ? presence.join(', ') : 'presença digital limitada';
}

function identifyAIOpportunities(content, sectors) {
  const opportunities = [];
  const lowerContent = content.toLowerCase();

  // Oportunidades genéricas baseadas em sinais no conteúdo
  if (lowerContent.includes('contacto') || lowerContent.includes('telefone') || lowerContent.includes('ligue')) {
    opportunities.push('Assistente telefónico IA para atender chamadas');
  }
  if (lowerContent.includes('email') || lowerContent.includes('formulário') || lowerContent.includes('contacte-nos')) {
    opportunities.push('Copiloto de email com IA para respostas mais rápidas');
  }
  if (lowerContent.includes('faq') || lowerContent.includes('perguntas frequentes') || lowerContent.includes('dúvidas')) {
    opportunities.push('Chatbot inteligente para FAQ e suporte');
  }
  if (lowerContent.includes('agend') || lowerContent.includes('marcaç') || lowerContent.includes('reserv')) {
    opportunities.push('Agendamento automático com IA');
  }
  if (lowerContent.includes('documento') || lowerContent.includes('contrato') || lowerContent.includes('proposta')) {
    opportunities.push('Automatização de documentos com IA');
  }

  // Se nada específico encontrado, sugerir com base no sector
  if (opportunities.length === 0) {
    opportunities.push('Assistente virtual para atendimento ao cliente');
    opportunities.push('Automatização de processos repetitivos com IA');
  }

  return opportunities.slice(0, 3).join('; ');
}

// --- Voice Formatting ---

function formatForVoice(info, queryName) {
  if (!info || !info.found) {
    return `Não encontrei informação específica sobre ${queryName}. Vou perguntar directamente.`;
  }

  let parts = [];

  // Nome e sector
  parts.push(`A empresa ${info.name || queryName} actua no sector de ${info.sector}`);

  // Resumo dos serviços (encurtado para voz)
  if (info.services_summary && !info.services_summary.includes('Não foi possível')) {
    const shortSummary = info.services_summary.substring(0, 150);
    parts.push(shortSummary);
  }

  // Dimensão
  if (info.size_estimate && !info.size_estimate.includes('não determinada')) {
    parts.push(`Dimensão estimada: ${info.size_estimate}`);
  }

  // Oportunidades IA
  if (info.ai_opportunities) {
    parts.push(`Oportunidades de IA identificadas: ${info.ai_opportunities}`);
  }

  return parts.join('. ') + '.';
}

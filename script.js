// Variáveis de Estado
let dadosIniciais = [];
let justificativas = [];
let indexEdicaoJustificativa = null;
let indexEdicaoData = null;

// Configuração Inicial (sem dados pessoais hardcoded no código público)
let config = {
    tituloBase: "",
    datasManual: "",
    tiposManual: {},
    githubOwner: "",
    githubRepo: "",
    githubBranch: "main",
    githubPath: "dados/presenca.json",
    githubToken: "",
    autoSyncNuvem: true
};

let datas = [];
let paginaAtual = 0;
let indexEdicaoTipo = null;
const tiposReuniao = [];
const menuDropdown = document.getElementById('menuDropdown');

let celulaAtiva = null;
let irmaoParaRemoverIndex = null;
let irmaoParaRemoverId = null;
let irmaoParaEditarIndex = null;
let irmaoParaEditarId = null;
let justificativaParaRemoverIndex = null;
let ultimaMovimentacaoColuna = null;
let timerSyncNuvem = null;

const CHAVE_STORAGE_DADOS = 'sistemaPresencaDados';
const CHAVE_STORAGE_CHAVES = 'sistemaPresencaChavesNuvem';

const paletaCores = [
    { fundo: "#e0f2fe", texto: "#0369a1", bolinha: "#0284c7" },
    { fundo: "#dcfce7", texto: "#15803d", bolinha: "#16a34a" },
    { fundo: "#fef08a", texto: "#854d0e", bolinha: "#a16207" },
    { fundo: "#fee2e2", texto: "#b91c1c", bolinha: "#dc2626" },
    { fundo: "#ffedd5", texto: "#c2410c", bolinha: "#ea580c" },
    { fundo: "#f3e8ff", texto: "#7e22ce", bolinha: "#9333ea" },
    { fundo: "#ccfbf1", texto: "#0f766e", bolinha: "#14b8a6" },
    { fundo: "#fce7f3", texto: "#be185d", bolinha: "#db2777" },
    { fundo: "#e0e7ff", texto: "#4338ca", bolinha: "#6366f1" },
    { fundo: "#f1f5f9", texto: "#475569", bolinha: "#94a3b8" },
    { fundo: "#fae8ff", texto: "#86198f", bolinha: "#c026d3" },
    { fundo: "#ffe4e6", texto: "#9f1239", bolinha: "#e11d48" },
    { fundo: "#ffedd5", texto: "#9a3412", bolinha: "#f97316" },
    { fundo: "#fef3c7", texto: "#92400e", bolinha: "#d97706" },
    { fundo: "#ecfccb", texto: "#3f6212", bolinha: "#84cc16" },
    { fundo: "#d9f99d", texto: "#365314", bolinha: "#65a30d" },
    { fundo: "#d1fae5", texto: "#065f46", bolinha: "#10b981" },
    { fundo: "#cffafe", texto: "#155e75", bolinha: "#06b6d4" },
    { fundo: "#e0f2fe", texto: "#075985", bolinha: "#0ea5e9" },
    { fundo: "#dbeafe", texto: "#1e40af", bolinha: "#3b82f6" },
    { fundo: "#ede9fe", texto: "#5b21b6", bolinha: "#8b5cf6" },
    { fundo: "#f5d0fe", texto: "#701a75", bolinha: "#d946ef" },
    { fundo: "#fce7f3", texto: "#9d174d", bolinha: "#ec4899" },
    { fundo: "#fecdd3", texto: "#881337", bolinha: "#fb7185" },
    { fundo: "#e7e5e4", texto: "#44403c", bolinha: "#78716c" },
    { fundo: "#f3f4f6", texto: "#1f2937", bolinha: "#6b7280" },
    { fundo: "#fef9c3", texto: "#713f12", bolinha: "#ca8a04" },
    { fundo: "#ccfbf1", texto: "#134e4a", bolinha: "#0d9488" }
];

const VERSAO_APP = '2026-12-03.6';

function registrarServiceWorker() {
    if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return;

    const haviaControlador = Boolean(navigator.serviceWorker.controller);
    let recarregando = false;

    // Quando uma versão nova assume o controle, recarrega (esperando fechar janelas abertas)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!haviaControlador || recarregando) return;
        recarregando = true;
        const tentarRecarregar = () => {
            if (document.querySelector('.modal-overlay.show')) {
                setTimeout(tentarRecarregar, 3000);
            } else {
                location.reload();
            }
        };
        tentarRecarregar();
    });

    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
            .then((reg) => {
                reg.update().catch(() => {});
                // Procura versão nova sempre que o app volta a ficar visível
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible') reg.update().catch(() => {});
                });
            })
            .catch((err) => console.warn('Falha ao registrar Service Worker:', err));
    });
}

const GITHUB_API = 'https://api.github.com';
const ATRASO_AUTO_BACKUP_MS = 5000;
let ultimoShaNuvem = null;
let envioEmAndamento = false;
let envioPendente = false;
let backupPendenteOffline = false;
let ultimoErroNuvem = '';

// O indicador do GitHub é apenas uma bolinha:
//   verde = sincronizado | amarelo piscando = conectando/enviando | vermelho = não sincronizado
// O texto detalhado fica no "title" (toque/pausa do mouse) e no aria-label (leitores de tela).
function atualizarStatusNuvem(estado, textoCustomizado = null) {
    const el = document.getElementById('statusNuvem');
    if (!el) return;
    el.classList.remove('cloud-offline', 'cloud-syncing', 'cloud-synced', 'cloud-error');
    let texto;
    if (estado === 'syncing') {
        el.classList.add('cloud-syncing');
        texto = textoCustomizado || 'GitHub: sincronizando...';
    } else if (estado === 'synced') {
        el.classList.add('cloud-synced');
        texto = textoCustomizado || 'GitHub: sincronizado';
    } else if (estado === 'error') {
        el.classList.add('cloud-error');
        texto = textoCustomizado || 'GitHub: erro ao sincronizar';
        if (ultimoErroNuvem) texto += ` — ${ultimoErroNuvem}`;
    } else {
        el.classList.add('cloud-offline');
        texto = textoCustomizado || 'GitHub: não configurado';
    }
    el.title = texto;
    el.setAttribute('aria-label', texto);
    el.setAttribute('aria-busy', estado === 'syncing' ? 'true' : 'false');
}

function carregarChavesNuvemLocais() {
    try {
        const raw = localStorage.getItem(CHAVE_STORAGE_CHAVES);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        config.githubOwner = String(parsed.githubOwner || '').trim();
        config.githubRepo = String(parsed.githubRepo || '').trim();
        config.githubBranch = String(parsed.githubBranch || 'main').trim();
        config.githubPath = String(parsed.githubPath || 'dados/presenca.json').trim();
        config.githubToken = String(parsed.githubToken || '').trim();
        config.autoSyncNuvem = parsed.autoSyncNuvem !== false;
    } catch (e) {
        console.warn('Erro ao ler configuração local do GitHub:', e);
    }
}

function salvarChavesNuvemLocais() {
    const payload = {
        githubOwner: String(config.githubOwner || '').trim(),
        githubRepo: String(config.githubRepo || '').trim(),
        githubBranch: String(config.githubBranch || 'main').trim(),
        githubPath: String(config.githubPath || 'dados/presenca.json').trim(),
        githubToken: String(config.githubToken || '').trim(),
        autoSyncNuvem: config.autoSyncNuvem !== false
    };
    localStorage.setItem(CHAVE_STORAGE_CHAVES, JSON.stringify(payload));
}

function caminhoGithubNormalizado() {
    return String(config.githubPath || '').trim().replace(/^\/+|\/+$/g, '');
}

function nuvemConfigurada() {
    return Boolean(
        String(config.githubOwner || '').trim() &&
        String(config.githubRepo || '').trim() &&
        String(config.githubToken || '').trim() &&
        caminhoGithubNormalizado()
    );
}

function montarUrlRepoGithub() {
    return `${GITHUB_API}/repos/${encodeURIComponent(String(config.githubOwner).trim())}/${encodeURIComponent(String(config.githubRepo).trim())}`;
}

function montarUrlConteudoGithub(comRef = true) {
    const segmentos = caminhoGithubNormalizado().split('/').filter(Boolean).map(encodeURIComponent).join('/');
    let url = `${montarUrlRepoGithub()}/contents/${segmentos}`;
    const branch = String(config.githubBranch || '').trim();
    if (comRef && branch) url += `?ref=${encodeURIComponent(branch)}`;
    return url;
}

function cabecalhosGithub(extras = {}) {
    return {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${String(config.githubToken).trim()}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...extras
    };
}

function mensagemErroGithub(status) {
    switch (status) {
        case 401: return 'Token inválido, expirado ou revogado.';
        case 403: return 'Sem permissão (o token precisa de Contents: Read and write neste repositório) ou limite de requisições atingido.';
        case 404: return 'Repositório, branch ou caminho não encontrado (ou o token não tem acesso a este repositório).';
        case 409:
        case 422: return 'Conflito de versão no GitHub. Tente sincronizar novamente.';
        default: return `Erro do GitHub (HTTP ${status}).`;
    }
}

class ErroGithub extends Error {
    constructor(status) {
        super(mensagemErroGithub(status));
        this.status = status;
    }
}

function textoParaBase64(texto) {
    const bytes = new TextEncoder().encode(texto);
    let binario = '';
    const bloco = 0x8000;
    for (let i = 0; i < bytes.length; i += bloco) {
        binario += String.fromCharCode.apply(null, bytes.subarray(i, i + bloco));
    }
    return btoa(binario);
}

function base64ParaTexto(base64) {
    const binario = atob(String(base64).replace(/\s/g, ''));
    const bytes = Uint8Array.from(binario, c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
}

function montarPayloadDadosPrivados() {
    const configSemChaves = {
        tituloBase: config.tituloBase || '',
        datasManual: config.datasManual || '',
        tiposManual: config.tiposManual || {},
        paginas: config.paginas || [{ datasManual: '', tiposManual: {} }],
        paginaAtual: paginaAtual || 0
    };
    return {
        irmaos: dadosIniciais,
        justificativas: justificativas,
        config: configSemChaves,
        atualizadoEm: new Date().toISOString()
    };
}

// Lê o arquivo do repositório. Retorna { existe, sha, conteudo }.
async function lerArquivoGithub() {
    const resp = await fetch(montarUrlConteudoGithub(true), {
        headers: cabecalhosGithub(),
        cache: 'no-store'
    });

    if (resp.status === 404) {
        // 404 pode ser "arquivo ainda não existe" ou "repositório inacessível": confirma o repositório.
        const repo = await fetch(montarUrlRepoGithub(), { headers: cabecalhosGithub(), cache: 'no-store' });
        if (!repo.ok) throw new ErroGithub(repo.status);
        return { existe: false, sha: null, conteudo: null };
    }
    if (!resp.ok) throw new ErroGithub(resp.status);

    const dados = await resp.json();
    if (Array.isArray(dados)) throw new Error('O caminho informado é uma pasta, não um arquivo.');

    let texto;
    if (dados.content && dados.encoding === 'base64') {
        texto = base64ParaTexto(dados.content);
    } else {
        // Arquivos acima de 1 MB não vêm em base64: busca o conteúdo bruto.
        const bruto = await fetch(montarUrlConteudoGithub(true), {
            headers: cabecalhosGithub({ 'Accept': 'application/vnd.github.raw+json' }),
            cache: 'no-store'
        });
        if (!bruto.ok) throw new ErroGithub(bruto.status);
        texto = await bruto.text();
    }
    return { existe: true, sha: dados.sha, conteudo: texto };
}


async function gravarArquivoGithub() {
    // Primeira vez neste navegador (versão base desconhecida): nunca sobrescreve um arquivo existente.
    if (!ultimoShaNuvem) {
        const atual = await lerArquivoGithub();
        if (atual.existe) {
            throw new ErroConflitoNuvem('Já existe um backup no GitHub que este navegador ainda não carregou.');
        }
    } else if (dadosLocaisVazios()) {
        throw new ErroConflitoNuvem('Os dados locais estão vazios; o envio foi bloqueado para não apagar o backup do GitHub.');
    }

    const conteudo = JSON.stringify(montarPayloadDadosPrivados(), null, 2);
    const corpo = {
        message: `Backup automático da lista de presença (${new Date().toISOString()})`,
        content: textoParaBase64(conteudo)
    };
    const branch = String(config.githubBranch || '').trim();
    if (branch) corpo.branch = branch;
    if (ultimoShaNuvem) corpo.sha = ultimoShaNuvem;

    const resp = await fetch(montarUrlConteudoGithub(false), {
        method: 'PUT',
        headers: cabecalhosGithub({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(corpo)
    });

    if (resp.ok) {
        const resultado = await resp.json();
        ultimoShaNuvem = resultado?.content?.sha || null;
        alteracoesNaoEnviadas = false;
        salvarEstadoSync();
        return;
    }
    if (resp.status === 409 || resp.status === 422) {
        // Outra versão foi gravada no GitHub (outro computador): NÃO sobrescreve.
        throw new ErroConflitoNuvem('O arquivo do GitHub foi alterado em outro lugar.');
    }
    throw new ErroGithub(resp.status);
}

const CHAVE_ESTADO_SYNC = 'sistemaPresencaEstadoSync';
let alteracoesNaoEnviadas = false;
let conflitoNuvem = false;
let ultimaVerificacaoRemota = 0;

class ErroConflitoNuvem extends Error {
    constructor(mensagem) {
        super(mensagem);
        this.conflito = true;
    }
}

function identificadorAlvoNuvem() {
    return [config.githubOwner, config.githubRepo, config.githubBranch, caminhoGithubNormalizado()]
        .map(v => String(v || '').trim()).join('|');
}

function carregarEstadoSync() {
    try {
        const raw = localStorage.getItem(CHAVE_ESTADO_SYNC);
        if (!raw) return;
        const e = JSON.parse(raw);
        // Só vale se for o mesmo repositório/arquivo
        if (e.alvo === identificadorAlvoNuvem()) ultimoShaNuvem = e.sha || null;
        alteracoesNaoEnviadas = Boolean(e.sujo);
    } catch (err) {
        console.warn('Erro ao ler estado de sincronização:', err);
    }
}

function salvarEstadoSync() {
    try {
        localStorage.setItem(CHAVE_ESTADO_SYNC, JSON.stringify({
            alvo: identificadorAlvoNuvem(),
            sha: ultimoShaNuvem || null,
            sujo: alteracoesNaoEnviadas
        }));
    } catch (err) {
        console.warn('Erro ao salvar estado de sincronização:', err);
    }
}

function dadosLocaisVazios() {
    return dadosIniciais.length === 0 && !datas.some(Boolean) && !(config.tituloBase || '').trim();
}

function horaAtualCurta() {
    return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function tratarErroNuvem(err, rotulo) {
    console.error(`Erro GitHub (${rotulo}):`, err);
    const semConexao = err instanceof TypeError || !navigator.onLine;
    ultimoErroNuvem = semConexao ? 'Sem conexão com a internet.' : (err.message || 'Erro desconhecido.');
    if (semConexao) {
        backupPendenteOffline = true;
        atualizarStatusNuvem('error', 'GitHub: sem conexão (será reenviado)');
    } else {
        atualizarStatusNuvem('error', `GitHub: ${rotulo}`);
    }
}


// ---------------------------------------------------------------------
// Resolução AUTOMÁTICA de diferenças entre este navegador e o GitHub
// (sem modais). Regras, em ordem:
//  1. Arquivo não existe no GitHub            -> envia os dados locais.
//  2. Este navegador está vazio / nunca lançou presenças e nunca sincronizou
//     -> carrega o GitHub (nunca sobrescreve com dados vazios).
//  3. Conteúdo idêntico (só mudou o "SHA"/data de gravação)
//     -> apenas confirma o SHA; nada é enviado nem baixado.
//  4. Conteúdo diferente -> a versão LOCAL prevalece e é enviada ao GitHub.
//     A versão anterior fica no histórico de commits do repositório e também
//     é guardada uma cópia de segurança neste navegador.
// ---------------------------------------------------------------------
const CHAVE_COPIA_SEGURANCA = 'sistemaPresencaCopiasSeguranca';

function guardarCopiaSeguranca(rotulo, texto) {
    try {
        const lista = JSON.parse(localStorage.getItem(CHAVE_COPIA_SEGURANCA) || '[]');
        lista.unshift({ rotulo, em: new Date().toISOString(), conteudo: texto });
        localStorage.setItem(CHAVE_COPIA_SEGURANCA, JSON.stringify(lista.slice(0, 3)));
    } catch (err) {
        console.warn('Não foi possível guardar a cópia de segurança:', err);
    }
}

function serializarCanonico(valor) {
    if (Array.isArray(valor)) return '[' + valor.map(serializarCanonico).join(',') + ']';
    if (valor && typeof valor === 'object') {
        return '{' + Object.keys(valor).sort().map(k => JSON.stringify(k) + ':' + serializarCanonico(valor[k])).join(',') + '}';
    }
    return JSON.stringify(valor === undefined ? null : valor);
}

function conteudoSemMetadados(obj) {
    const copia = JSON.parse(JSON.stringify(obj || {}));
    delete copia.atualizadoEm;
    if (copia.config) delete copia.config.paginaAtual; // só indica a página que estava aberta
    return serializarCanonico(copia);
}

function conteudoLocalIgualAoRemoto(textoRemoto) {
    try {
        return conteudoSemMetadados(JSON.parse(textoRemoto)) === conteudoSemMetadados(montarPayloadDadosPrivados());
    } catch (err) {
        return false;
    }
}

function dadosLocaisSemPresencas() {
    return !dadosIniciais.some(i => i && i.presencas && Object.keys(i.presencas).length > 0);
}

// Retorna 'criado' | 'carregado' | 'igual' | 'local'
async function resolverDiferencaNuvemAutomatico(remotoJaLido = null) {
    const remoto = remotoJaLido || await lerArquivoGithub();

    if (!remoto.existe) {
        ultimoShaNuvem = null;
        if (dadosLocaisVazios()) return 'igual';
        await gravarArquivoGithub();
        return 'criado';
    }

    const nuncaSincronizou = !ultimoShaNuvem;
    if (dadosLocaisVazios() || (nuncaSincronizou && dadosLocaisSemPresencas())) {
        aplicarRemotoNoNavegador(remoto);
        return 'carregado';
    }

    if (conteudoLocalIgualAoRemoto(remoto.conteudo)) {
        ultimoShaNuvem = remoto.sha;
        alteracoesNaoEnviadas = false;
        conflitoNuvem = false;
        ultimoErroNuvem = '';
        salvarEstadoSync();
        return 'igual';
    }

    // Versão local prevalece
    guardarCopiaSeguranca('GitHub antes de ser substituído', remoto.conteudo);
    ultimoShaNuvem = remoto.sha;
    conflitoNuvem = false;
    await gravarArquivoGithub();
    return 'local';
}

function textoStatusResolucao(resultado) {
    const h = horaAtualCurta();
    switch (resultado) {
        case 'carregado': return `GitHub: atualizado às ${h}`;
        case 'igual': return `GitHub: em dia (${h})`;
        default: return `GitHub: sincronizado às ${h}`;
    }
}

let timerNovaTentativaNuvem = null;
function agendarNovaTentativaNuvem() {
    if (timerNovaTentativaNuvem) return;
    timerNovaTentativaNuvem = setTimeout(() => {
        timerNovaTentativaNuvem = null;
        verificarAtualizacaoRemota();
    }, 20000);
}

async function enviarBackupNuvem() {
    if (!nuvemConfigurada()) {
        atualizarStatusNuvem('offline');
        return false;
    }
    if (conflitoNuvem) {
        atualizarStatusNuvem('error', 'GitHub: conflito — clique em "Sincronizar GitHub"');
        return false;
    }
    if (envioEmAndamento) {
        envioPendente = true;
        return false;
    }
    envioEmAndamento = true;
    try {
        do {
            envioPendente = false;
            atualizarStatusNuvem('syncing', 'GitHub: salvando...');
            await gravarArquivoGithub();
        } while (envioPendente);
        backupPendenteOffline = false;
        ultimoErroNuvem = '';
        atualizarStatusNuvem('synced', `GitHub: salvo às ${horaAtualCurta()}`);
        return true;
    } catch (err) {
        if (err && err.conflito) {
            try {
                const resultado = await resolverDiferencaNuvemAutomatico();
                backupPendenteOffline = false;
                ultimoErroNuvem = '';
                atualizarStatusNuvem('synced', textoStatusResolucao(resultado));
                return true;
            } catch (err2) {
                // Falha temporária (rede, concorrência): tenta de novo sozinho em alguns segundos
                tratarErroNuvem(err2, 'nova tentativa em instantes');
                agendarNovaTentativaNuvem();
            }
        } else {
            tratarErroNuvem(err, 'falha no envio');
        }
        return false;
    } finally {
        envioEmAndamento = false;
    }
}


function agendarBackupNuvem() {
    if (!nuvemConfigurada()) {
        atualizarStatusNuvem('offline');
        return;
    }
    if (conflitoNuvem) {
        atualizarStatusNuvem('error', 'GitHub: conflito — clique em "Sincronizar GitHub"');
        return;
    }
    if (config.autoSyncNuvem === false) {
        atualizarStatusNuvem('offline', 'GitHub: auto-backup pausado');
        return;
    }
    if (timerSyncNuvem) clearTimeout(timerSyncNuvem);
    atualizarStatusNuvem('syncing', 'GitHub: aguardando envio...');
    timerSyncNuvem = setTimeout(() => {
        timerSyncNuvem = null;
        enviarBackupNuvem();
    }, ATRASO_AUTO_BACKUP_MS);
}

function descarregarBackupPendente() {
    if (timerSyncNuvem) {
        clearTimeout(timerSyncNuvem);
        timerSyncNuvem = null;
        enviarBackupNuvem();
    }
}


function aplicarRemotoNoNavegador(remoto) {
    const conteudo = JSON.parse(remoto.conteudo);
    aplicarConteudoImportado(conteudo);
    recalcularEstruturaTabela();
    salvarNoNavegador({ agendarNuvem: false });
    ultimoShaNuvem = remoto.sha;
    alteracoesNaoEnviadas = false;
    conflitoNuvem = false;
    ultimoErroNuvem = '';
    salvarEstadoSync();
    atualizarStatusNuvem('synced', `GitHub: atualizado às ${horaAtualCurta()}`);
}

async function buscarBackupNuvem(silencioso = false) {
    if (!nuvemConfigurada()) {
        if (!silencioso) alert('Configure usuário, repositório, caminho do arquivo e token na engrenagem antes de sincronizar.');
        atualizarStatusNuvem('offline');
        return false;
    }
    atualizarStatusNuvem('syncing', 'GitHub: baixando...');
    try {
        const remoto = await lerArquivoGithub();
        if (!remoto.existe) {
            atualizarStatusNuvem('synced', 'GitHub: pronto (arquivo ainda não existe)');
            if (!silencioso) alert('O arquivo ainda não existe no repositório. Ele será criado automaticamente ao salvar.');
            return false;
        }
        aplicarRemotoNoNavegador(remoto);
        if (!silencioso) alert('Dados baixados do GitHub com sucesso!');
        return true;
    } catch (err) {
        tratarErroNuvem(err, 'falha ao baixar');
        if (!silencioso) alert(`Não foi possível baixar os dados do GitHub.\n\n${ultimoErroNuvem}`);
        return false;
    }
}

// Ao abrir a página / voltar para a aba: traz do GitHub o que foi salvo em outro computador.
async function verificarAtualizacaoRemota() {
    if (!nuvemConfigurada() || envioEmAndamento) return;
    ultimaVerificacaoRemota = Date.now();
    atualizarStatusNuvem('syncing', 'GitHub: verificando...');
    try {
        const remoto = await lerArquivoGithub();
        if (!remoto.existe) {
            atualizarStatusNuvem('synced', 'GitHub: pronto (arquivo ainda não existe)');
            if (!dadosLocaisVazios()) agendarBackupNuvem();
            return;
        }
        if (remoto.sha === ultimoShaNuvem) {
            if (alteracoesNaoEnviadas) agendarBackupNuvem();
            else atualizarStatusNuvem('synced', 'GitHub: em dia');
            return;
        }
        // O GitHub tem uma versão diferente da que este navegador conhece
        const podeCarregar = !alteracoesNaoEnviadas && (ultimoShaNuvem || dadosLocaisVazios());
        if (podeCarregar) {
            aplicarRemotoNoNavegador(remoto);
            return;
        }
        // Diferença detectada: resolve automaticamente (sem perguntar)
        const resultado = await resolverDiferencaNuvemAutomatico(remoto);
        atualizarStatusNuvem('synced', textoStatusResolucao(resultado));
    } catch (err) {
        tratarErroNuvem(err, 'falha ao verificar');
        if (!(err instanceof ErroGithub) || err.status >= 500 || err.status === 409 || err.status === 422) agendarNovaTentativaNuvem();
    }
}

async function resolverConflitoNuvem() {
    // Mantido por compatibilidade: agora a decisão é automática (ver resolverDiferencaNuvemAutomatico)
    try {
        const resultado = await resolverDiferencaNuvemAutomatico();
        atualizarStatusNuvem('synced', textoStatusResolucao(resultado));
    } catch (err) {
        tratarErroNuvem(err, 'falha na sincronização');
        alert(`Não foi possível sincronizar com o GitHub.\n\n${ultimoErroNuvem}`);
    }
}


async function sincronizarNuvemManual() {
    if (!nuvemConfigurada()) {
        alert('Abra a engrenagem ao lado do título para configurar o repositório e o token do GitHub.');
        return;
    }
    if (timerSyncNuvem) { clearTimeout(timerSyncNuvem); timerSyncNuvem = null; }
    if (conflitoNuvem) {
        await resolverConflitoNuvem();
        return;
    }
    const ok = await enviarBackupNuvem();
    if (conflitoNuvem) {
        await resolverConflitoNuvem();
    } else if (!ok && !envioPendente) {
        alert(`Não foi possível enviar para o GitHub.\n\n${ultimoErroNuvem}`);
    }
}

async function baixarDaNuvemAgora() {
    if (!confirm('Substituir os registros locais pelos registros salvos no GitHub?')) return;
    await buscarBackupNuvem(false);
}

function alternarVisibilidadeToken() {
    const input = document.getElementById('inputGithubToken');
    const btn = document.getElementById('btnToggleToken');
    const mostrar = input.type === 'password';
    input.type = mostrar ? 'text' : 'password';
    btn.textContent = mostrar ? 'Ocultar' : 'Mostrar';
}

function converterDataTabela(dataTexto) {
    if (!dataTexto) return null;
    const partes = String(dataTexto).trim().split("/");
    if (partes.length !== 3) return null;

    const dia = parseInt(partes[0], 10);
    const mes = parseInt(partes[1], 10);
    let ano = parseInt(partes[2], 10);
    if (![dia, mes, ano].every(Number.isFinite)) return null;
    if (ano < 100) ano += 2000;

    const data = new Date(ano, mes - 1, dia);
    data.setHours(0, 0, 0, 0);
    return Number.isNaN(data.getTime()) ? null : data;
}

function dataLocalHoje() {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return hoje;
}

function obterMesAnoData(dataTexto) {
    const data = converterDataTabela(dataTexto);
    if (!data) return null;
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
}

function obterMesAnoLegado(dataTexto) {
    if (!dataTexto) return null;
    if (/^\d{4}-\d{2}$/.test(String(dataTexto))) return String(dataTexto);
    return obterMesAnoData(dataTexto);
}

function membroEstaAtivoNaData(irmao, dataTexto) {
    const mesEvento = obterMesAnoData(dataTexto);
    if (!mesEvento) return true;

    const mesInicio = obterMesAnoLegado(irmao.dataInicioMes || irmao.dataInicio);
    if (mesInicio && mesEvento < mesInicio) return false;

    const mesSaida = obterMesAnoLegado(irmao.dataDesligamentoMes || irmao.dataDesligamento);
    if (mesSaida && mesEvento > mesSaida) return false;
    return true;
}

function membroDeveAparecerNaTabela(irmao) {
    if (!datas.some(Boolean)) return !irmao.dataDesligamentoMes && !irmao.dataDesligamento;
    return datas.some(data => data && membroEstaAtivoNaData(irmao, data));
}

function mesAnoAtualLocal() {
    const hoje = dataLocalHoje();
    return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
}

function garantirPaginasConfig() {
    if (!config || typeof config !== 'object') config = {};
    if (!Array.isArray(config.paginas) || config.paginas.length === 0) {
        config.paginas = [{
            datasManual: String(config.datasManual || ''),
            tiposManual: config.tiposManual && typeof config.tiposManual === 'object' ? config.tiposManual : {}
        }];
    }
    config.paginas = config.paginas.map(pagina => ({
        datasManual: String(pagina?.datasManual || ''),
        tiposManual: pagina?.tiposManual && typeof pagina.tiposManual === 'object' ? pagina.tiposManual : {}
    }));
    paginaAtual = Math.max(0, Math.min(Number.parseInt(config.paginaAtual, 10) || 0, config.paginas.length - 1));
}

function salvarPaginaAtualNaConfig() {
    garantirPaginasConfig();
    config.paginas[paginaAtual] = {
        datasManual: datas.join(','),
        tiposManual: { ...config.tiposManual }
    };
    config.datasManual = datas.join(',');
    config.tiposManual = { ...config.paginas[paginaAtual].tiposManual };
    config.paginaAtual = paginaAtual;
}

function calcularDatasManuais() {
    garantirPaginasConfig();
    const pagina = config.paginas[paginaAtual];
    const manuais = String(pagina.datasManual || '').split(',').map(d => d.trim()).slice(0, 12);
    datas = Array.from({ length: 12 }, (_, index) => manuais[index] || '');

    config.tiposManual = { ...pagina.tiposManual };
    tiposReuniao.length = 0;
    for (let index = 0; index < 12; index++) {
        tiposReuniao.push(String(pagina.tiposManual[index] || '').trim().toUpperCase());
    }

    const tituloExibicao = (config.tituloBase || '').trim() || 'Lista de Presença';
    const titulo = document.getElementById('tituloPrincipal');
    if (titulo) titulo.textContent = tituloExibicao;
    document.title = tituloExibicao;
}

function normalizarChaveData(dataTexto) {
    const data = converterDataTabela(dataTexto);
    if (!data) return String(dataTexto || '').trim();
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
}

function obterDatasDeTodasAsPaginas() {
    garantirPaginasConfig();
    return config.paginas.flatMap((pagina, indicePagina) =>
        String(pagina.datasManual || '').split(',').map((data, indiceColuna) => ({
            data: data.trim(), indicePagina, indiceColuna
        })).filter(item => item.data)
    );
}

function paginaAtualEstaCompleta() {
    return datas.length === 12 && datas.every(Boolean) && tiposReuniao.length === 12 && tiposReuniao.every(Boolean);
}

// ---- Visão de smartphone: mostra 3 datas por vez dentro da página de 12 colunas ----
// Os dados continuam em páginas de 12 datas (nada muda no arquivo/GitHub);
// apenas a exibição é "fatiada" em 4 grupos de 3 colunas.
const COLUNAS_MOBILE = 3;
let janelaMobile = null;

function ehVisaoMobile() {
    return window.matchMedia('(max-width: 700px)').matches;
}

function grupoMobileTemDatas(grupo) {
    return datas.slice(grupo * COLUNAS_MOBILE, (grupo + 1) * COLUNAS_MOBILE).some(Boolean);
}

function grupoMobileCompleto(grupo) {
    const fatia = datas.slice(grupo * COLUNAS_MOBILE, (grupo + 1) * COLUNAS_MOBILE);
    return fatia.length === COLUNAS_MOBILE && fatia.every(Boolean);
}

function garantirJanelaMobile() {
    const ultimoGrupo = 12 / COLUNAS_MOBILE - 1;
    if (janelaMobile === null) {
        // Ao abrir, mostra o grupo da data mais recente da página
        let ultima = -1;
        datas.forEach((d, i) => { if (d) ultima = i; });
        janelaMobile = Math.floor(Math.max(0, ultima) / COLUNAS_MOBILE);
    }
    janelaMobile = Math.max(0, Math.min(janelaMobile, ultimoGrupo));
}

function podeAvancarNaPaginaMobile() {
    const ultimoGrupo = 12 / COLUNAS_MOBILE - 1;
    return janelaMobile < ultimoGrupo && (grupoMobileTemDatas(janelaMobile + 1) || grupoMobileCompleto(janelaMobile));
}

// Período exibido abaixo do título, a partir dos meses das datas da página:
//  - um ano só:       "Junho a Novembro de 2026" (ou "Junho de 2026" se for um mês só)
//  - anos diferentes: último mês cadastrado de cada ano, ex.: "Dezembro de 2026 a Fevereiro de 2027"
// Sem nenhuma data válida na página, devolve texto vazio.
const NOMES_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function obterPeriodoDaPagina() {
    const itens = (datas || [])
        .map(d => converterDataTabela(d))
        .filter(Boolean)
        .map(d => ({ ano: d.getFullYear(), mes: d.getMonth() }));
    if (!itens.length) return '';

    const anos = [...new Set(itens.map(i => i.ano))].sort((x, y) => x - y);
    const mesesDoAno = ano => itens.filter(i => i.ano === ano).map(i => i.mes);

    if (anos.length === 1) {
        const meses = mesesDoAno(anos[0]);
        const primeiro = Math.min(...meses);
        const ultimo = Math.max(...meses);
        return primeiro === ultimo
            ? `${NOMES_MESES[primeiro]} de ${anos[0]}`
            : `${NOMES_MESES[primeiro]} a ${NOMES_MESES[ultimo]} de ${anos[0]}`;
    }

    const anoInicial = anos[0];
    const anoFinal = anos[anos.length - 1];
    const mesInicial = Math.max(...mesesDoAno(anoInicial));
    const mesFinal = Math.max(...mesesDoAno(anoFinal));
    return `${NOMES_MESES[mesInicial]} de ${anoInicial} a ${NOMES_MESES[mesFinal]} de ${anoFinal}`;
}

function textoPeriodoOuPagina() {
    return obterPeriodoDaPagina() || `Página ${paginaAtual + 1}`;
}

// ---- Impressão: "ANO (01/02)" em cada folha ----
// O cabeçalho da tabela se repete nas folhas, mas um texto repetido não consegue mudar de número;
// por isso o ano e a numeração vão para a margem superior da folha (contadores de página do navegador).
function navegadorSuportaNumeracaoNaMargem() {
    const m = /Chrome\/(\d+)/.exec(navigator.userAgent);
    return Boolean(m) && Number(m[1]) >= 131; // Chrome/Edge 131+ suportam @page margin boxes
}

function escaparTextoCss(texto) {
    return String(texto).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ');
}

function prepararImpressao() {
    if (!navegadorSuportaNumeracaoNaMargem()) return;
    const titulo = ((config.tituloBase || '').trim() || 'Lista de Presença').toLocaleUpperCase('pt-BR');
    const periodo = textoPeriodoOuPagina();
    let estilo = document.getElementById('estiloImpressaoNumeracao');
    if (!estilo) {
        estilo = document.createElement('style');
        estilo.id = 'estiloImpressaoNumeracao';
        document.head.appendChild(estilo);
    }
    estilo.textContent = `
        @page {
            margin-top: 22mm;
            @top-center {
                content: "${escaparTextoCss(titulo)}" "\\A" "${escaparTextoCss(periodo)} (" counter(page, decimal-leading-zero) "/" counter(pages, decimal-leading-zero) ")";
                white-space: pre;
                text-align: center;
                vertical-align: middle;
                font: 700 14px/1.4 Inter, Arial, sans-serif;
                color: #4338ca;
                width: 100%;
                background: #e0e7ff;
                background-clip: padding-box;
                border: 1px solid #cbd5e1;
                border-top: 6mm solid #fff;
            }
        }
        @media print { thead tr:first-child { display: none !important; } }
    `;
}

function finalizarImpressao() {
    const estilo = document.getElementById('estiloImpressaoNumeracao');
    if (estilo) estilo.remove();
}
window.addEventListener('beforeprint', prepararImpressao);
window.addEventListener('afterprint', finalizarImpressao);

function atualizarNavegacaoPaginas() {
    const esquerda = document.getElementById('navPageLeft');
    const direita = document.getElementById('navPageRight');
    const podeIrProximaPagina = paginaAtual < config.paginas.length - 1 || paginaAtualEstaCompleta();
    let mostrarEsquerda = paginaAtual > 0;
    let mostrarDireita = podeIrProximaPagina;

    const tabela = document.getElementById('tabelaPresenca');
    if (ehVisaoMobile()) {
        garantirJanelaMobile();
        if (tabela) tabela.dataset.janela = String(janelaMobile);
        mostrarEsquerda = janelaMobile > 0 || paginaAtual > 0;
        mostrarDireita = podeAvancarNaPaginaMobile() || (janelaMobile === 12 / COLUNAS_MOBILE - 1 && podeIrProximaPagina);
    } else if (tabela) {
        delete tabela.dataset.janela;
    }

    if (esquerda) esquerda.style.visibility = mostrarEsquerda ? 'visible' : 'hidden';
    if (direita) direita.style.visibility = mostrarDireita ? 'visible' : 'hidden';
    const indicador = document.getElementById('pageIndicator');
    if (indicador) indicador.textContent = textoPeriodoOuPagina();
}

function navegarPagina(direcao) {
    // Smartphone: as setas primeiro percorrem os grupos de 3 datas da página
    if (ehVisaoMobile()) {
        garantirJanelaMobile();
        if (direcao > 0 && podeAvancarNaPaginaMobile()) { janelaMobile++; atualizarNavegacaoPaginas(); return; }
        if (direcao < 0 && janelaMobile > 0) { janelaMobile--; atualizarNavegacaoPaginas(); return; }
        if (direcao > 0 && janelaMobile < 12 / COLUNAS_MOBILE - 1) return;
    }
    salvarPaginaAtualNaConfig();
    const destino = paginaAtual + direcao;
    if (destino < 0) return;
    if (destino >= config.paginas.length) {
        if (direcao !== 1 || !paginaAtualEstaCompleta()) return;
        config.paginas.push({ datasManual: '', tiposManual: {} });
    }
    paginaAtual = destino;
    config.paginaAtual = paginaAtual;
    janelaMobile = direcao > 0 ? 0 : 12 / COLUNAS_MOBILE - 1;
    recalcularEstruturaTabela();
    salvarNoNavegador({ agendarNuvem: false });
}

function obterSlotColuna(posicao) {
    const indicePagina = Math.floor(posicao / 12);
    const indiceColuna = posicao % 12;
    while (config.paginas.length <= indicePagina) {
        config.paginas.push({ datasManual: '', tiposManual: {} });
    }
    const pagina = config.paginas[indicePagina];
    const listaDatas = String(pagina.datasManual || '').split(',').map(v => v.trim());
    return {
        indicePagina,
        indiceColuna,
        pagina,
        listaDatas,
        data: listaDatas[indiceColuna] || '',
        tipo: String(pagina.tiposManual?.[indiceColuna] || '').trim().toUpperCase()
    };
}

function gravarSlotColuna(slot, data, tipo) {
    const pagina = config.paginas[slot.indicePagina];
    const listaDatas = String(pagina.datasManual || '').split(',').map(v => v.trim());
    listaDatas[slot.indiceColuna] = data || '';
    while (listaDatas.length < 12) listaDatas.push('');
    pagina.datasManual = listaDatas.slice(0, 12).join(',');
    pagina.tiposManual = pagina.tiposManual || {};
    if (tipo) pagina.tiposManual[slot.indiceColuna] = tipo;
    else delete pagina.tiposManual[slot.indiceColuna];
}

function moverColuna(direcao, indiceColuna) {
    salvarPaginaAtualNaConfig();
    const origemPosicao = paginaAtual * 12 + indiceColuna;
    const destinoPosicao = origemPosicao + direcao;
    if (destinoPosicao < 0) {
        alert('Esta coluna já está no início dos registros.');
        return;
    }

    const origem = obterSlotColuna(origemPosicao);
    if (!origem.data) {
        alert('Preencha a data desta coluna antes de movimentá-la.');
        return;
    }
    const destino = obterSlotColuna(destinoPosicao);
    if (destino.data || destino.tipo) {
        alert('O espaço ao lado não está vazio. Mova primeiro a coluna que ocupa esse espaço.');
        return;
    }

    ultimaMovimentacaoColuna = {
        config: JSON.parse(JSON.stringify(config)),
        presencas: dadosIniciais.map(i => ({ id: String(i.id), presencas: JSON.parse(JSON.stringify(i.presencas || {})) }))
    };

    gravarSlotColuna(destino, origem.data, origem.tipo);
    gravarSlotColuna(origem, '', '');
    paginaAtual = destino.indicePagina;
    config.paginaAtual = paginaAtual;
    recalcularEstruturaTabela();
    salvarNoNavegador();
    const btnDesfazer = document.getElementById('btnDesfazerMovimentacao');
    if (btnDesfazer) btnDesfazer.style.display = 'inline-flex';
}

function desfazerMovimentacaoColuna() {
    if (!ultimaMovimentacaoColuna) return;
    if (!confirm('Desfazer a última movimentação/limpeza?')) return;
    config = JSON.parse(JSON.stringify(ultimaMovimentacaoColuna.config));
    ultimaMovimentacaoColuna.presencas.forEach(item => {
        const irmao = dadosIniciais.find(i => String(i.id) === item.id);
        if (irmao) irmao.presencas = JSON.parse(JSON.stringify(item.presencas));
    });
    ultimaMovimentacaoColuna = null;
    paginaAtual = Math.max(0, Math.min(Number(config.paginaAtual) || 0, config.paginas.length - 1));
    recalcularEstruturaTabela();
    salvarNoNavegador();
    const btnDesfazer = document.getElementById('btnDesfazerMovimentacao');
    if (btnDesfazer) btnDesfazer.style.display = 'none';
}

function recalcularEstruturaTabela() {
    calcularDatasManuais();
    configurarCabecalho();
    renderizarTabela();
}

function abrirModalConfig() {
    const elVersao = document.getElementById('versaoApp');
    if (elVersao) elVersao.textContent = `Versão do aplicativo: ${VERSAO_APP}`;
    document.getElementById('inputTituloBase').value = config.tituloBase || "";
    document.getElementById('inputGithubOwner').value = config.githubOwner || "";
    document.getElementById('inputGithubRepo').value = config.githubRepo || "";
    document.getElementById('inputGithubBranch').value = config.githubBranch || "main";
    document.getElementById('inputGithubPath').value = config.githubPath || "dados/presenca.json";
    document.getElementById('inputGithubToken').value = config.githubToken || "";
    document.getElementById('inputAutoSyncNuvem').checked = config.autoSyncNuvem !== false;
    document.getElementById('modalConfig').classList.add('show');
}


async function salvarConfiguracao() {
    const alvoAnterior = identificadorAlvoNuvem();
    config.tituloBase = document.getElementById('inputTituloBase').value.trim();
    config.githubOwner = document.getElementById('inputGithubOwner').value.trim();
    config.githubRepo = document.getElementById('inputGithubRepo').value.trim();
    config.githubBranch = document.getElementById('inputGithubBranch').value.trim() || "main";
    config.githubPath = document.getElementById('inputGithubPath').value.trim() || "dados/presenca.json";
    config.githubToken = document.getElementById('inputGithubToken').value.trim();
    config.autoSyncNuvem = document.getElementById('inputAutoSyncNuvem').checked;

    if (identificadorAlvoNuvem() !== alvoAnterior) {
        ultimoShaNuvem = null;
        conflitoNuvem = false;
    }

    salvarChavesNuvemLocais();
    recalcularEstruturaTabela();
    salvarNoNavegador({ agendarNuvem: false });
    salvarEstadoSync();
    fecharModal('modalConfig');

    if (!nuvemConfigurada()) {
        atualizarStatusNuvem('offline');
        return;
    }

    atualizarStatusNuvem('syncing', 'GitHub: verificando...');
    try {
        const remoto = await lerArquivoGithub();

        if (!remoto.existe) {
            const ok = await enviarBackupNuvem();
            alert(ok ? 'Conexão com o GitHub OK. Backup criado no repositório privado!' : `Não foi possível enviar para o GitHub.\n\n${ultimoErroNuvem}`);
            return;
        }

        if (remoto.sha === ultimoShaNuvem) {
            alert('Conexão com o GitHub OK. Este navegador já está em dia.');
            if (alteracoesNaoEnviadas) agendarBackupNuvem();
            else atualizarStatusNuvem('synced', 'GitHub: em dia');
            return;
        }

        // Já existe backup que este navegador não conhece: decide automaticamente (sem perguntar)
        const resultado = await resolverDiferencaNuvemAutomatico(remoto);
        atualizarStatusNuvem('synced', textoStatusResolucao(resultado));
        alert(resultado === 'carregado'
            ? 'Dados carregados do GitHub com sucesso!'
            : 'Conexão com o GitHub OK. Dados sincronizados.');
    } catch (err) {
        tratarErroNuvem(err, 'falha na conexão');
        alert(`Não foi possível acessar o GitHub.\n\n${ultimoErroNuvem}`);
    }
}

function gerarIdIrmao() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return `irmao-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function garantirIdsIrmaos() {
    const usados = new Set();
    dadosIniciais.forEach(irmao => {
        if (!irmao.id || usados.has(String(irmao.id))) irmao.id = gerarIdIrmao();
        usados.add(String(irmao.id));
    });
}

function salvarNoNavegador(opcoes = {}) {
    const { agendarNuvem = true } = opcoes;
    garantirIdsIrmaos();
    salvarPaginaAtualNaConfig();
    salvarChavesNuvemLocais();

    const quantidadePaginasAntes = Array.isArray(config.paginas) ? config.paginas.length : 0;
    const paginaAntesDaLimpeza = paginaAtual;
    limparPaginasVazias();
    if (paginaAtual !== paginaAntesDaLimpeza) {
        recalcularEstruturaTabela();
    } else if (config.paginas.length !== quantidadePaginasAntes) {
        atualizarNavegacaoPaginas();
    }

    const dados = {
        irmaos: dadosIniciais,
        justificativas: justificativas,
        config: {
            tituloBase: config.tituloBase || '',
            datasManual: config.datasManual || '',
            tiposManual: config.tiposManual || {},
            paginas: config.paginas,
            paginaAtual: config.paginaAtual
        }
    };
    localStorage.setItem(CHAVE_STORAGE_DADOS, JSON.stringify(dados));

    if (agendarNuvem) {
        alteracoesNaoEnviadas = true;
        salvarEstadoSync();
        agendarBackupNuvem();
    }
}

function limparPaginasVazias() {
    if (!config || !Array.isArray(config.paginas) || config.paginas.length === 0) {
        config.paginas = [{ datasManual: '', tiposManual: {} }];
        paginaAtual = 0;
        config.paginaAtual = 0;
        return;
    }

    const indiceAtualOriginal = Math.max(0, Math.min(paginaAtual, config.paginas.length - 1));
    const paginasNormalizadas = config.paginas.map(pagina => {
        const listaDatas = String(pagina?.datasManual || '').split(',').map(d => d.trim()).slice(0, 12);
        while (listaDatas.length < 12) listaDatas.push('');

        const tiposOriginais = pagina?.tiposManual && typeof pagina.tiposManual === 'object'
            ? pagina.tiposManual : {};
        const tiposManual = {};
        listaDatas.forEach((data, indice) => {
            const tipo = String(tiposOriginais[indice] || '').trim().toUpperCase();
            if (data && tipo) tiposManual[indice] = tipo;
        });

        return {
            pagina: { datasManual: listaDatas.join(','), tiposManual },
            temRegistros: listaDatas.some(data => data !== '')
        };
    });

    const paginasAntesDaAtual = paginasNormalizadas
        .slice(0, indiceAtualOriginal)
        .filter(item => item.temRegistros).length;
    const paginasValidas = paginasNormalizadas
        .filter(item => item.temRegistros)
        .map(item => item.pagina);

    config.paginas = paginasValidas.length ? paginasValidas : [{ datasManual: '', tiposManual: {} }];
    paginaAtual = Math.min(paginasAntesDaAtual, config.paginas.length - 1);
    config.paginaAtual = paginaAtual;

    config.datasManual = config.paginas[paginaAtual].datasManual;
    config.tiposManual = { ...config.paginas[paginaAtual].tiposManual };
}

function carregarDoNavegador() {
    carregarChavesNuvemLocais();
    const dadosSalvos = localStorage.getItem(CHAVE_STORAGE_DADOS);

    if (dadosSalvos) {
        try {
            const parsed = JSON.parse(dadosSalvos);
            const chavesPreservadas = {
        githubOwner: config.githubOwner,
        githubRepo: config.githubRepo,
        githubBranch: config.githubBranch,
        githubPath: config.githubPath,
        githubToken: config.githubToken,
        autoSyncNuvem: config.autoSyncNuvem
    };

            if (parsed.config) {
                config = { ...parsed.config, ...chavesPreservadas };
            }
            calcularDatasManuais();

            dadosIniciais = Array.isArray(parsed.irmaos) ? parsed.irmaos : [];
            justificativas = Array.isArray(parsed.justificativas) ? parsed.justificativas : [];
            garantirIdsIrmaos();

            dadosIniciais.forEach(irmao => {
                if (!irmao.dataInicioMes && irmao.dataInicio) irmao.dataInicioMes = obterMesAnoLegado(irmao.dataInicio);
                if (!irmao.dataDesligamentoMes && irmao.dataDesligamento) irmao.dataDesligamentoMes = obterMesAnoLegado(irmao.dataDesligamento);
            });

            dadosIniciais.forEach(irmao => {
                if (Array.isArray(irmao.presencas)) {
                    const novoFormato = {};
                    irmao.presencas.forEach((val, index) => {
                        if (val && datas[index]) {
                            novoFormato[datas[index]] = val;
                        }
                    });
                    irmao.presencas = novoFormato;
                } else if (!irmao.presencas || typeof irmao.presencas !== 'object') {
                    irmao.presencas = {};
                }
            });

            justificativas.forEach(j => {
                if (!j.cor || !j.cor.bolinha) {
                    j.cor = obterNovaCor(j.sigla);
                }
            });

            return true;
        } catch (e) {
            console.error("Erro ao carregar dados.", e);
        }
    }

    // Estado inicial vazio/neutro para manter o código público livre de dados pessoais
    config = {
        ...config,
        tituloBase: "",
        datasManual: "",
        tiposManual: {},
        paginas: [{ datasManual: '', tiposManual: {} }],
        paginaAtual: 0
    };
    calcularDatasManuais();
    dadosIniciais = [];
    justificativas = [];
    return false;
}

function gerarCorAPartirDaBolinha(hex) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const misturar = (c, alvo, f) => Math.round(c + (alvo - c) * f);
    const paraHex = (rr, gg, bb) => '#' + [rr, gg, bb].map(v => v.toString(16).padStart(2, '0')).join('');
    return {
        fundo: paraHex(misturar(r, 255, 0.85), misturar(g, 255, 0.85), misturar(b, 255, 0.85)),
        texto: paraHex(misturar(r, 0, 0.5), misturar(g, 0, 0.5), misturar(b, 0, 0.5)),
        bolinha: hex.toLowerCase()
    };
}

function obterNovaCor(siglaAtual = null) {
    const coresEmUso = justificativas
        .filter(j => j.sigla !== siglaAtual)
        .map(j => j.cor ? j.cor.bolinha : "");

    for (const cor of paletaCores) {
        if (!coresEmUso.includes(cor.bolinha)) return cor;
    }
    return paletaCores[Math.floor(Math.random() * (paletaCores.length - 1))];
}

async function init() {
    registrarServiceWorker();
    const tinhaDadosLocais = carregarDoNavegador();
    recalcularEstruturaTabela();
    configurarEventosGlobais();

    carregarEstadoSync();
    if (nuvemConfigurada()) {
        await verificarAtualizacaoRemota();
    } else {
        atualizarStatusNuvem('offline');
    }
}

function configurarCabecalho() {
    const rowCabecalho = document.getElementById('cabecalhoDatas');
    const headerTop = document.getElementById('headerTop');

    while (rowCabecalho.cells.length > 2) {
        rowCabecalho.deleteCell(2);
    }

    headerTop.colSpan = 15;

    datas.forEach((data, index) => {
        const thData = document.createElement('th');
        thData.className = "date-col";

        const spanData = document.createElement('span');
        spanData.textContent = data || "---";
        spanData.style.display = "block";
        spanData.style.minHeight = "20px";
        thData.appendChild(spanData);

        const spanTipo = document.createElement('div');
        spanTipo.className = "type-col";
        spanTipo.title = "Clique para preencher a sigla/descrição";
        spanTipo.onclick = (e) => {
            e.stopPropagation();
            abrirModalEditarTipo(index);
        };
        spanTipo.textContent = tiposReuniao[index] || "---";
        spanTipo.style.display = "block";
        spanTipo.style.minHeight = "22px";
        spanTipo.style.marginTop = "4px";
        thData.appendChild(spanTipo);

        const acoesMover = document.createElement('div');
        acoesMover.className = 'column-move-actions';
        const btnEsquerda = document.createElement('button');
        btnEsquerda.type = 'button';
        btnEsquerda.textContent = '←';
        btnEsquerda.title = 'Mover esta coluna uma posição para a esquerda';
        btnEsquerda.disabled = (paginaAtual * 12 + index) === 0;
        btnEsquerda.onclick = (e) => { e.stopPropagation(); moverColuna(-1, index); };
        const btnDireita = document.createElement('button');
        btnDireita.type = 'button';
        btnDireita.textContent = '→';
        btnDireita.title = 'Mover esta coluna uma posição para a direita';
        btnDireita.onclick = (e) => { e.stopPropagation(); moverColuna(1, index); };
        acoesMover.append(btnEsquerda, btnDireita);
        thData.appendChild(acoesMover);

        thData.title = "Clique para preencher ou alterar a data";
        thData.onclick = (e) => {
            e.stopPropagation();
            abrirModalEditarData(index, data);
        };

        rowCabecalho.appendChild(thData);
    });

    const thPresenca = document.createElement('th');
    thPresenca.textContent = "Presença";
    thPresenca.style.padding = "8px";
    thPresenca.style.width = "90px";
    thPresenca.style.minWidth = "90px";
    rowCabecalho.appendChild(thPresenca);

    if (!modoSelecaoColunas) {
        const barraAntiga = document.getElementById('selecaoTodasPagina');
        if (barraAntiga) barraAntiga.remove();
        setTimeout(() => {
            document.documentElement.style.setProperty('--h-top', headerTop.offsetHeight + 'px');
        }, 10);
        atualizarNavegacaoPaginas();
        return;
    }

    const ths = rowCabecalho.querySelectorAll('th.date-col');

    ths.forEach((th, index) => {
        if (th.querySelector('.checkbox-coluna')) return;

        const label = document.createElement('label');
        label.className = 'checkbox-coluna';
        label.title = 'Selecionar esta coluna (Shift+clique para intervalo)';

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = colunaEstaSelecionada(index);
        chk.addEventListener('click', (e) => {
            e.stopPropagation();
            alternarSelecaoColuna(index, e.shiftKey);
        });
        label.appendChild(chk);

        th.insertBefore(label, th.firstChild);

        if (colunaEstaSelecionada(index)) th.classList.add('coluna-selecionada');
        else th.classList.remove('coluna-selecionada');

        th.onclick = (e) => {
            if (e.target.closest('.checkbox-coluna') || e.target.closest('.column-move-actions')) return;
            e.stopPropagation();
            alternarSelecaoColuna(index, e.shiftKey);
        };
    });

    const headerTopTitle = document.querySelector('.header-top-title');
    if (headerTopTitle && !document.getElementById('selecaoTodasPagina')) {
        const wrap = document.createElement('div');
        wrap.id = 'selecaoTodasPagina';
        wrap.style.cssText = 'display:inline-flex; gap:6px; align-items:center; margin-left: 15px; flex-wrap: wrap;';

        const btnTodas = document.createElement('button');
        btnTodas.type = 'button';
        btnTodas.id = 'btnSelecionarTodasPagina';
        btnTodas.className = 'btn btn-outline';
        btnTodas.style.cssText = 'height:28px; padding:0 10px; font-size:12px; background: white;';
        btnTodas.textContent = 'Selecionar todas desta página';
        btnTodas.onclick = (e) => { e.stopPropagation(); selecionarTodasDaPagina(); };

        const btnNenhuma = document.createElement('button');
        btnNenhuma.type = 'button';
        btnNenhuma.className = 'btn btn-outline';
        btnNenhuma.style.cssText = 'height:28px; padding:0 10px; font-size:12px; background: white;';
        btnNenhuma.textContent = 'Limpar seleção';
        btnNenhuma.onclick = (e) => { e.stopPropagation(); limparSelecaoDaPagina(); };

        wrap.append(btnTodas, btnNenhuma);
        headerTopTitle.appendChild(wrap);
    }

    setTimeout(() => {
        document.documentElement.style.setProperty('--h-top', headerTop.offsetHeight + 'px');
    }, 10);

    atualizarNavegacaoPaginas();
}

window.addEventListener('resize', () => {
    const h = document.getElementById('headerTop');
    if (h) document.documentElement.style.setProperty('--h-top', h.offsetHeight + 'px');
});

function abrirModalEditarData(index, dataAtual) {
    indexEdicaoData = index;
    document.getElementById('inputNovaData').value = dataAtual;
    document.getElementById('modalEditarData').classList.add('show');
    setTimeout(() => document.getElementById('inputNovaData').focus(), 100);
}

function salvarDataInline() {
    if (indexEdicaoData === null) return;

    const novoValor = document.getElementById('inputNovaData').value.trim();
    const dataAnterior = datas[indexEdicaoData];

    if (novoValor) {
        const chaveNova = normalizarChaveData(novoValor);
        const duplicada = obterDatasDeTodasAsPaginas().some(item =>
            !(item.indicePagina === paginaAtual && item.indiceColuna === indexEdicaoData) &&
            normalizarChaveData(item.data) === chaveNova
        );
        if (duplicada) {
            alert('Esta data já foi cadastrada em outra coluna ou página. Escolha uma data diferente.');
            return;
        }

        const dataNova = converterDataTabela(novoValor);
        if (!dataNova) {
            alert('Informe uma data válida no formato DD/MM/AAAA.');
            return;
        }

        const posicaoAtual = paginaAtual * 12 + indexEdicaoData;
        const registrosOrdenados = obterDatasDeTodasAsPaginas()
            .filter(item => !(item.indicePagina === paginaAtual && item.indiceColuna === indexEdicaoData))
            .map(item => ({
                ...item,
                posicao: item.indicePagina * 12 + item.indiceColuna,
                dataConvertida: converterDataTabela(item.data)
            }))
            .filter(item => item.dataConvertida);

        const anterior = registrosOrdenados
            .filter(item => item.posicao < posicaoAtual)
            .sort((a, b) => b.posicao - a.posicao)[0];
        const posterior = registrosOrdenados
            .filter(item => item.posicao > posicaoAtual)
            .sort((a, b) => a.posicao - b.posicao)[0];

        if (anterior && dataNova <= anterior.dataConvertida) {
            alert(`Data fora de ordem. A data desta coluna deve ser posterior à data anterior (${anterior.data}). Revise o lançamento.`);
            return;
        }
        if (posterior && dataNova >= posterior.dataConvertida) {
            alert(`Data fora de ordem. A data desta coluna deve ser anterior à próxima data (${posterior.data}). Revise o lançamento.`);
            return;
        }
    }

    datas[indexEdicaoData] = novoValor;

    if (dataAnterior && novoValor && dataAnterior !== novoValor) {
        dadosIniciais.forEach(irmao => {
            if (Object.prototype.hasOwnProperty.call(irmao.presencas || {}, dataAnterior)) {
                if (!irmao.presencas[novoValor]) irmao.presencas[novoValor] = irmao.presencas[dataAnterior];
                delete irmao.presencas[dataAnterior];
            }
        });
    }

    salvarPaginaAtualNaConfig();
    fecharModal('modalEditarData');
    recalcularEstruturaTabela();
    salvarNoNavegador();
}

function abrirModalEditarTipo(index) {
    indexEdicaoTipo = index;
    document.getElementById('inputNovoTipo').value = tiposReuniao[index] || "";
    document.getElementById('modalEditarTipo').classList.add('show');
    setTimeout(() => {
        const inp = document.getElementById('inputNovoTipo');
        inp.focus(); inp.select();
    }, 100);
}

function salvarTipoInline() {
    if (indexEdicaoTipo === null) return;
    const valor = document.getElementById('inputNovoTipo').value.trim().toUpperCase();

    config.tiposManual[indexEdicaoTipo] = valor;
    if (config.paginas && config.paginas[paginaAtual]) config.paginas[paginaAtual].tiposManual[indexEdicaoTipo] = valor;

    fecharModal('modalEditarTipo');
    indexEdicaoTipo = null;
    recalcularEstruturaTabela();
    salvarNoNavegador();
}

function renderizarTabela() {
    const corpoTabela = document.getElementById('corpoTabela');
    corpoTabela.innerHTML = '';

    dadosIniciais.forEach((irmao, rowIndex) => {
        if (!membroDeveAparecerNaTabela(irmao)) return;

        const tr = document.createElement('tr');

        const tdNum = document.createElement('td');
        tdNum.textContent = String(rowIndex + 1).padStart(2, '0');
        tdNum.style.color = "#94a3b8";
        tdNum.style.fontSize = "12px";
        tr.appendChild(tdNum);

        const tdNome = document.createElement('td');
        tdNome.className = "nome-cell";
        tdNome.textContent = irmao.nome;
        tdNome.title = irmao.nome;
        tr.appendChild(tdNome);

        for (let colIndex = 0; colIndex < 12; colIndex++) {
            const td = document.createElement('td');
            td.className = "editable";
            td.dataset.row = rowIndex;
            td.dataset.col = colIndex;

            const dataRef = datas[colIndex];
            const ativoNaData = Boolean(dataRef) && membroEstaAtivoNaData(irmao, dataRef);
            const valor = ativoNaData ? (irmao.presencas[dataRef] || "") : "";

            td.dataset.value = valor;
            td.textContent = valor;

            aplicarCorCelula(td, valor);
            if (ativoNaData) {
                td.onclick = function(e) {
                    e.stopPropagation();
                    abrirMenu(this, e);
                };
            } else {
                td.classList.remove('editable');
                td.classList.add('fora-periodo-membro');
            }

            tr.appendChild(td);
        }

        const tdPerc = document.createElement('td');
        tdPerc.className = "percentual";
        tdPerc.id = `perc-${rowIndex}`;
        tr.appendChild(tdPerc);

        corpoTabela.appendChild(tr);
    });

    atualizarTodosPercentuais();
}

function obterCorPorSigla(sigla) {
    if (!sigla) return null;
    const just = justificativas.find(j => j.sigla === sigla.trim().toUpperCase());
    if (just && just.cor) return just.cor;
    return paletaCores[9];
}

function aplicarCorCelula(td, valor) {
    td.style.backgroundColor = "";
    td.style.color = "";
    td.style.fontWeight = "700";

    if (!valor) return;

    const cor = obterCorPorSigla(valor);
    if (cor) {
        td.style.backgroundColor = cor.fundo;
        td.style.color = cor.texto;
        if (valor.trim().toUpperCase() === "F") td.style.fontWeight = "800";
    }
}

function abrirModalAdicionar() {
    document.getElementById('nomeNovoIrmao').value = '';
    document.getElementById('mesInicioIrmao').value = mesAnoAtualLocal();
    document.getElementById('modalAdicionar').classList.add('show');
    setTimeout(() => document.getElementById('nomeNovoIrmao').focus(), 100);
}

function salvarNovoIrmao() {
    const input = document.getElementById('nomeNovoIrmao');
    const nome = input.value.trim();
    const mesInicio = document.getElementById('mesInicioIrmao').value;

    if (!nome) {
        alert("Por favor, digite um nome válido.");
        input.focus();
        return;
    }

    if (!/^\d{4}-\d{2}$/.test(mesInicio)) {
        alert("Informe o mês e o ano de entrada.");
        document.getElementById('mesInicioIrmao').focus();
        return;
    }

    const nomeNormalizado = normalizarNomeIrmao(nome);
    const jaCadastrado = dadosIniciais.some(irmao => normalizarNomeIrmao(irmao.nome) === nomeNormalizado);
    if (jaCadastrado) {
        alert("Este nome já está cadastrado. Verifique o nome informado.");
        input.focus();
        return;
    }

    const novoIrmao = {
        id: gerarIdIrmao(),
        nome: nome.replace(/\s+/g, ' '),
        presencas: {},
        dataInicioMes: mesInicio
    };
    dadosIniciais.push(novoIrmao);
    dadosIniciais.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    renderizarTabela();
    salvarNoNavegador();
    fecharModal('modalAdicionar');
}

function normalizarNomeIrmao(nome) {
    return String(nome || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .toLocaleLowerCase("pt-BR");
}



function abrirModalEditarIrmao() {
    document.getElementById('buscaEdicaoIrmao').value = '';
    definirVisaoEditarIrmao('edicao');
    document.getElementById('modalEditarIrmaoLista').classList.add('show');
    setTimeout(() => document.getElementById('buscaEdicaoIrmao').focus(), 100);
}


function renderizarListaEdicaoIrmao() {
    const lista = document.getElementById('listaEdicaoIrmao');
    const termo = normalizarNomeIrmao(document.getElementById('buscaEdicaoIrmao').value);
    lista.innerHTML = '';

    const ativos = dadosIniciais
        .map((irmao, index) => ({ irmao, index }))
        .filter(item => !item.irmao.dataDesligamentoMes && !item.irmao.dataDesligamento)
        .sort((a, b) => a.irmao.nome.localeCompare(b.irmao.nome, 'pt-BR'));
    const ordenados = termo
        ? ativos.filter(item => normalizarNomeIrmao(item.irmao.nome).includes(termo))
        : ativos;

    if (!ordenados.length) {
        lista.textContent = termo ? 'Nenhum nome encontrado.' : 'Nenhum registro ativo cadastrado.';
        return;
    }

    ordenados.forEach(({ irmao, index }) => {
        const item = document.createElement('div');
        item.className = 'remove-item';
        const areaNome = document.createElement('div');
        areaNome.className = 'member-list-name';
        const nome = document.createElement('strong');
        nome.textContent = irmao.nome;
        const entrada = document.createElement('small');
        entrada.textContent = `Entrada: ${formatarMesAnoExibicao(obterMesAnoLegado(irmao.dataInicioMes || irmao.dataInicio))}`;
        areaNome.append(nome, entrada);
        const botao = document.createElement('button');
        botao.className = 'btn-icon edit';
        botao.title = 'Editar nome e data de entrada';
        botao.innerHTML = '<svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 20h9M16.5 3.5a2.12 2.12 0 013 3L8 18l-4 1 1-4 11.5-11.5z"></path></svg>';
        botao.onclick = () => iniciarEdicaoNomeIrmao(index);
        item.append(areaNome, botao);
        lista.appendChild(item);
    });
}

function definirVisaoEditarIrmao(visao) {
    const duplicados = visao === 'duplicados';
    const titulo = document.getElementById('tituloModalEditarIrmao');
    const botao = document.getElementById('btnAlternarDuplicados');
    const listaEdicao = document.getElementById('listaEdicaoIrmao');
    const listaDup = document.getElementById('listaDuplicidades');

    titulo.textContent = duplicados ? 'Corrigir duplicados' : 'Editar Nome';
    listaEdicao.style.display = duplicados ? 'none' : '';
    document.getElementById('buscaEdicaoWrapper').style.display = duplicados ? 'none' : '';
    listaDup.style.display = duplicados ? '' : 'none';
    botao.classList.toggle('ativo', duplicados);

    if (duplicados) {
        botao.textContent = '← Voltar para Editar';
        renderizarGerenciadorDuplicidades();
    } else {
        const qtd = obterGruposDuplicados().length;
        botao.textContent = qtd > 0 ? `Corrigir duplicados (${qtd})` : 'Corrigir duplicados';
        renderizarListaEdicaoIrmao();
    }
}

function alternarVisaoDuplicados() {
    const emDuplicados = document.getElementById('listaDuplicidades').style.display !== 'none';
    definirVisaoEditarIrmao(emDuplicados ? 'edicao' : 'duplicados');
}


function iniciarEdicaoNomeIrmao(index) {
    irmaoParaEditarIndex = index;
    irmaoParaEditarId = String(dadosIniciais[index].id);
    const irmao = dadosIniciais[index];
    document.getElementById('nomeEditadoIrmao').value = irmao.nome;
    document.getElementById('mesEntradaEditadoIrmao').value = obterMesAnoLegado(irmao.dataInicioMes || irmao.dataInicio) || '';
    fecharModal('modalEditarIrmaoLista');
    document.getElementById('modalEditarNomeIrmao').classList.add('show');
    setTimeout(() => document.getElementById('nomeEditadoIrmao').focus(), 100);
}


function contarPresencasForaDoPeriodo(irmao, mesInicio, mesSaida) {
    return Object.keys(irmao.presencas || {}).filter(dataRef => {
        if (!irmao.presencas[dataRef]) return false;
        const mes = obterMesAnoData(dataRef);
        if (!mes) return false;
        return (mesInicio && mes < mesInicio) || (mesSaida && mes > mesSaida);
    });
}

function salvarNomeEditadoIrmao() {
    const indiceAtual = dadosIniciais.findIndex(i => String(i.id) === String(irmaoParaEditarId));
    if (indiceAtual < 0) return;
    irmaoParaEditarIndex = indiceAtual;
    const input = document.getElementById('nomeEditadoIrmao');
    const inputEntrada = document.getElementById('mesEntradaEditadoIrmao');
    const novoNome = input.value.trim().replace(/\s+/g, ' ');
    const novaEntrada = inputEntrada.value;
    if (!novoNome) {
        alert('Por favor, digite um nome válido.');
        input.focus();
        return;
    }
    const normalizado = normalizarNomeIrmao(novoNome);
    const duplicado = dadosIniciais.some((irmao, index) =>
        index !== irmaoParaEditarIndex && normalizarNomeIrmao(irmao.nome) === normalizado
    );
    if (duplicado) {
        alert('Já existe um registro cadastrado com esse nome. Informe um nome diferente.');
        input.focus();
        return;
    }
    if (novaEntrada && !/^\d{4}-\d{2}$/.test(novaEntrada)) {
        alert('Informe um mês e ano de entrada válidos.');
        inputEntrada.focus();
        return;
    }

    const irmao = dadosIniciais[irmaoParaEditarIndex];
    const mesSaida = obterMesAnoLegado(irmao.dataDesligamentoMes || irmao.dataDesligamento);
    if (novaEntrada && mesSaida && novaEntrada > mesSaida) {
        alert('A data de entrada não pode ser posterior à data de saída.');
        inputEntrada.focus();
        return;
    }

    // Presenças anteriores à nova entrada ficariam fora do período: pede confirmação antes de apagar
    const fora = novaEntrada ? contarPresencasForaDoPeriodo(irmao, novaEntrada, null) : [];
    if (fora.length > 0) {
        const ok = confirm(`Existem ${fora.length} lançamento(s) de presença de ${irmao.nome} anteriores a ${formatarMesAnoExibicao(novaEntrada)}.\n\nSe continuar, esses lançamentos serão APAGADOS.\n\nOK = continuar e apagar. Cancelar = voltar.`);
        if (!ok) return;
        fora.forEach(dataRef => delete irmao.presencas[dataRef]);
    }

    irmao.nome = novoNome;
    if (novaEntrada) irmao.dataInicioMes = novaEntrada;
    else delete irmao.dataInicioMes;
    delete irmao.dataInicio;

    dadosIniciais.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    irmaoParaEditarIndex = null;
    irmaoParaEditarId = null;
    renderizarTabela();
    salvarNoNavegador();
    fecharModal('modalEditarNomeIrmao');
}

let abaGerenciamentoIrmaosAtual = 'ativos';

function abrirModalRemover() {
    alternarAbaGerenciamentoIrmaos('ativos');
    document.getElementById('modalRemoverLista').classList.add('show');
}

function alternarAbaGerenciamentoIrmaos(aba) {
    abaGerenciamentoIrmaosAtual = aba === 'desligados' ? 'desligados' : 'ativos';
    document.getElementById('abaIrmaosAtivos').classList.toggle('active', abaGerenciamentoIrmaosAtual === 'ativos');
    document.getElementById('abaIrmaosDesligados').classList.toggle('active', abaGerenciamentoIrmaosAtual === 'desligados');
    renderizarListaGerenciamentoIrmaos();
}

function renderizarListaGerenciamentoIrmaos() {
    const lista = document.getElementById('listaRemocao');
    lista.innerHTML = '';
    const desligado = abaGerenciamentoIrmaosAtual === 'desligados';
    const listaOrdenada = dadosIniciais
        .filter(irmao => desligado
            ? Boolean(irmao.dataDesligamentoMes || irmao.dataDesligamento)
            : !irmao.dataDesligamentoMes && !irmao.dataDesligamento)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    if (!listaOrdenada.length) {
        lista.textContent = desligado ? 'Nenhum registro desligado.' : 'Nenhum registro ativo cadastrado.';
        return;
    }

    listaOrdenada.forEach(irmao => {
        const item = document.createElement('div');
        item.className = 'remove-item';
        const areaNome = document.createElement('div');
        areaNome.className = 'member-list-name';
        const nome = document.createElement('strong');
        nome.textContent = irmao.nome;
        areaNome.appendChild(nome);
        if (desligado) {
            const saida = document.createElement('small');
            saida.textContent = `Desligado em: ${formatarMesAnoExibicao(obterMesAnoLegado(irmao.dataDesligamentoMes || irmao.dataDesligamento))}`;
            areaNome.appendChild(saida);
        }
        const acoes = document.createElement('div');
        acoes.className = 'member-list-actions';

        if (desligado) {
            const btnEditarSaida = document.createElement('button');
            btnEditarSaida.className = 'btn-icon edit';
            btnEditarSaida.title = `Editar data de saída de ${irmao.nome}`;
            btnEditarSaida.innerHTML = '<svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 20h9M16.5 3.5a2.12 2.12 0 013 3L8 18l-4 1 1-4 11.5-11.5z"></path></svg>';
            btnEditarSaida.onclick = () => abrirEdicaoSaida(irmao.id);

            const btnReativar = document.createElement('button');
            btnReativar.className = 'btn btn-outline-blue btn-member-action';
            btnReativar.textContent = 'Reativar';
            btnReativar.title = `Reativar ${irmao.nome}`;
            btnReativar.onclick = () => reativarIrmao(irmao.id);

            const btnExcluir = document.createElement('button');
            btnExcluir.className = 'btn btn-danger btn-member-action';
            btnExcluir.textContent = 'Excluir definitivamente';
            btnExcluir.title = `Excluir ${irmao.nome} e todo o histórico`;
            btnExcluir.onclick = () => excluirIrmaoDefinitivamente(irmao.id);
            acoes.append(btnEditarSaida, btnReativar, btnExcluir);
        } else {
            const btnDesligar = document.createElement('button');
            btnDesligar.className = 'btn-icon danger';
            btnDesligar.innerHTML = '<svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>';
            btnDesligar.title = 'Desligar registro';
            btnDesligar.onclick = () => solicitarConfirmacaoRemocao(irmao.id);
            acoes.appendChild(btnDesligar);
        }
        item.append(areaNome, acoes);
        lista.appendChild(item);
    });
}

let irmaoParaEditarSaidaId = null;

function abrirEdicaoSaida(id) {
    const irmao = dadosIniciais.find(i => String(i.id) === String(id));
    if (!irmao) return;
    irmaoParaEditarSaidaId = String(irmao.id);
    document.getElementById('textoEditarSaida').innerHTML = '';
    const forte = document.createElement('strong');
    forte.textContent = irmao.nome;
    document.getElementById('textoEditarSaida').append('Altere o mês e ano de saída de ', forte, '.');
    document.getElementById('mesSaidaEditadoIrmao').value = obterMesAnoLegado(irmao.dataDesligamentoMes || irmao.dataDesligamento) || mesAnoAtualLocal();
    fecharModal('modalRemoverLista');
    document.getElementById('modalEditarSaida').classList.add('show');
    setTimeout(() => document.getElementById('mesSaidaEditadoIrmao').focus(), 100);
}

function voltarParaListaDesligados() {
    alternarAbaGerenciamentoIrmaos('desligados');
    document.getElementById('modalRemoverLista').classList.add('show');
}

function cancelarEdicaoSaida() {
    irmaoParaEditarSaidaId = null;
    fecharModal('modalEditarSaida');
    voltarParaListaDesligados();
}

function salvarSaidaEditada() {
    const irmao = dadosIniciais.find(i => String(i.id) === String(irmaoParaEditarSaidaId));
    if (!irmao) return;
    const input = document.getElementById('mesSaidaEditadoIrmao');
    const mesSaida = input.value;
    if (!/^\d{4}-\d{2}$/.test(mesSaida)) {
        alert('Informe o mês e o ano de saída.');
        input.focus();
        return;
    }
    const mesEntrada = obterMesAnoLegado(irmao.dataInicioMes || irmao.dataInicio);
    if (mesEntrada && mesSaida < mesEntrada) {
        alert('A data de saída não pode ser anterior à data de entrada.');
        input.focus();
        return;
    }

    const fora = contarPresencasForaDoPeriodo(irmao, null, mesSaida);
    if (fora.length > 0) {
        const ok = confirm(`Existem ${fora.length} lançamento(s) de presença de ${irmao.nome} posteriores a ${formatarMesAnoExibicao(mesSaida)}.\n\nSe continuar, esses lançamentos serão APAGADOS.\n\nOK = continuar e apagar. Cancelar = voltar.`);
        if (!ok) return;
        fora.forEach(dataRef => delete irmao.presencas[dataRef]);
    }

    irmao.dataDesligamentoMes = mesSaida;
    delete irmao.dataDesligamento;
    irmaoParaEditarSaidaId = null;
    renderizarTabela();
    salvarNoNavegador();
    fecharModal('modalEditarSaida');
    voltarParaListaDesligados();
}

function formatarMesAnoExibicao(valor) {
    if (!valor || !/^\d{4}-\d{2}$/.test(valor)) return 'Não informado';
    const [ano, mes] = valor.split('-').map(Number);
    return new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

function reativarIrmao(id) {
    const irmao = dadosIniciais.find(i => String(i.id) === String(id));
    if (!irmao || (!irmao.dataDesligamentoMes && !irmao.dataDesligamento)) return;
    if (!window.confirm(`Reativar ${irmao.nome}? O histórico existente será preservado.`)) return;
    delete irmao.dataDesligamentoMes;
    delete irmao.dataDesligamento;
    renderizarTabela();
    salvarNoNavegador();
    renderizarListaGerenciamentoIrmaos();
}

function excluirIrmaoDefinitivamente(id) {
    const indice = dadosIniciais.findIndex(i => String(i.id) === String(id));
    if (indice < 0) return;
    const nome = dadosIniciais[indice].nome;
    const confirmado = window.confirm(`ATENÇÃO: excluir ${nome} definitivamente?\n\nO cadastro e TODO o histórico de presença vinculado a ele serão apagados.`);
    if (!confirmado) return;
    dadosIniciais.splice(indice, 1);
    renderizarTabela();
    salvarNoNavegador();
    renderizarListaGerenciamentoIrmaos();
}

function solicitarConfirmacaoRemocao(id) {
    irmaoParaRemoverId = String(id);
    irmaoParaRemoverIndex = dadosIniciais.findIndex(i => String(i.id) === irmaoParaRemoverId && !i.dataDesligamentoMes && !i.dataDesligamento);
    if (irmaoParaRemoverIndex === -1) return;

    const nome = dadosIniciais[irmaoParaRemoverIndex].nome;
    const texto = document.getElementById('textoConfirmacao');
    texto.innerHTML = `Informe o mês e ano em que <strong>${nome}</strong> saiu. Os registros até esse mês serão preservados; os meses seguintes ficarão bloqueados.`;
    document.getElementById('mesSaidaIrmao').value = mesAnoAtualLocal();

    fecharModal('modalRemoverLista');
    document.getElementById('modalConfirmarRemocao').classList.add('show');
}

function confirmarRemocao() {
    if (irmaoParaRemoverIndex === null || !irmaoParaRemoverId) return;
    const mesSaida = document.getElementById('mesSaidaIrmao').value;
    if (!/^\d{4}-\d{2}$/.test(mesSaida)) {
        alert('Informe o mês e o ano de saída.');
        document.getElementById('mesSaidaIrmao').focus();
        return;
    }

    const indiceAtual = dadosIniciais.findIndex(i => String(i.id) === String(irmaoParaRemoverId));
    const irmao = indiceAtual >= 0 ? dadosIniciais[indiceAtual] : null;
    if (irmao) {
        irmao.dataDesligamentoMes = mesSaida;
        delete irmao.dataDesligamento;

        Object.keys(irmao.presencas || {}).forEach(dataRef => {
            const mesEvento = obterMesAnoData(dataRef);
            if (mesEvento && mesEvento > mesSaida) delete irmao.presencas[dataRef];
        });
    }

    renderizarTabela();
    salvarNoNavegador();
    fecharModal('modalConfirmarRemocao');
    if (document.getElementById('modalRemoverLista').classList.contains('show')) {
        alternarAbaGerenciamentoIrmaos('ativos');
    }
    irmaoParaRemoverIndex = null;
    irmaoParaRemoverId = null;
}

function obterGruposDuplicados() {
    const grupos = new Map();
    dadosIniciais.forEach(irmao => {
        const chave = normalizarNomeIrmao(irmao.nome);
        if (!chave) return;
        if (!grupos.has(chave)) grupos.set(chave, []);
        grupos.get(chave).push(irmao);
    });
    return [...grupos.values()].filter(grupo => grupo.length > 1)
        .sort((a, b) => a[0].nome.localeCompare(b[0].nome, 'pt-BR'));
}

function renderizarGerenciadorDuplicidades() {
    const lista = document.getElementById('listaDuplicidades');
    lista.innerHTML = '';
    const grupos = obterGruposDuplicados();
    if (!grupos.length) {
        const vazio = document.createElement('div');
        vazio.style.cssText = 'padding:18px;text-align:center;color:var(--text-muted);';
        vazio.textContent = 'Nenhum cadastro duplicado foi encontrado.';
        lista.appendChild(vazio);
        return;
    }

    grupos.forEach((grupo, grupoIndex) => {
        const card = document.createElement('section');
        card.className = 'duplicate-group';
        const titulo = document.createElement('div');
        titulo.className = 'duplicate-group-title';
        titulo.textContent = `${grupo[0].nome} — ${grupo.length} cadastros`;
        card.appendChild(titulo);

        const explicacao = document.createElement('p');
        explicacao.className = 'duplicate-group-help';
        explicacao.textContent = 'Escolha o cadastro que permanecerá. Os registros dos outros serão incorporados a ele.';
        card.appendChild(explicacao);

        grupo.forEach((irmao, i) => {
            const label = document.createElement('label');
            label.className = 'duplicate-choice';
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = `duplicado-principal-${grupoIndex}`;
            radio.value = String(irmao.id);
            radio.checked = i === 0;
            const nome = document.createElement('span');
            nome.textContent = irmao.nome;
            const detalhe = document.createElement('small');
            const total = Object.keys(irmao.presencas || {}).filter(data => irmao.presencas[data]).length;
            detalhe.textContent = `${total} lançamento(s) de presença`;
            label.append(radio, nome, detalhe);
            card.appendChild(label);
        });

        const acao = document.createElement('button');
        acao.type = 'button';
        acao.className = 'btn btn-primary duplicate-merge-button';
        acao.textContent = 'Unificar históricos e remover duplicados';
        acao.onclick = () => unificarGrupoDuplicado(grupo.map(i => String(i.id)), card.querySelector(`input[name="duplicado-principal-${grupoIndex}"]:checked`)?.value);
        card.appendChild(acao);
        lista.appendChild(card);
    });
}

function unificarGrupoDuplicado(idsGrupo, idPrincipal) {
    const grupo = dadosIniciais.filter(i => idsGrupo.includes(String(i.id)));
    const principal = grupo.find(i => String(i.id) === String(idPrincipal));
    if (!principal || grupo.length < 2) return;

    const datasConflitantes = new Map();
    grupo.forEach(irmao => Object.entries(irmao.presencas || {}).forEach(([data, valor]) => {
        if (!valor) return;
        if (!datasConflitantes.has(data)) datasConflitantes.set(data, new Set());
        datasConflitantes.get(data).add(valor);
    }));

    const mescladas = { ...(principal.presencas || {}) };
    for (const [data, valoresSet] of datasConflitantes.entries()) {
        const valores = [...valoresSet];
        if (valores.length === 1) {
            mescladas[data] = valores[0];
            continue;
        }
        const opcoes = valores.map((valor, i) => `${i + 1} = ${valor}`).join('\n');
        const padrao = valores.indexOf(principal.presencas?.[data]);
        const resposta = window.prompt(`Há registros diferentes para ${data}.\n${opcoes}\n\nDigite o número da informação que deseja manter:`, String(padrao >= 0 ? padrao + 1 : 1));
        if (resposta === null) return;
        const escolha = Number(resposta) - 1;
        if (!Number.isInteger(escolha) || escolha < 0 || escolha >= valores.length) {
            alert('Escolha inválida. A unificação foi cancelada.');
            return;
        }
        mescladas[data] = valores[escolha];
    }

    if (!window.confirm(`Confirma unificar ${grupo.length} cadastros em “${principal.nome}”?`)) return;

    principal.presencas = mescladas;
    const inicios = grupo.map(i => obterMesAnoLegado(i.dataInicioMes || i.dataInicio)).filter(Boolean);
    principal.dataInicioMes = grupo.some(i => !i.dataInicioMes && !i.dataInicio)
        ? undefined
        : (inicios.length ? inicios.sort()[0] : undefined);
    const desligamentos = grupo.map(i => obterMesAnoLegado(i.dataDesligamentoMes || i.dataDesligamento)).filter(Boolean);
    principal.dataDesligamentoMes = desligamentos.length === grupo.length
        ? desligamentos.sort().at(-1)
        : undefined;

    const idsRemover = new Set(grupo.filter(i => i !== principal).map(i => String(i.id)));
    dadosIniciais = dadosIniciais.filter(i => !idsRemover.has(String(i.id)));
    delete principal.dataInicio;
    delete principal.dataDesligamento;
    if (principal.dataInicioMes === undefined) delete principal.dataInicioMes;
    if (principal.dataDesligamentoMes === undefined) delete principal.dataDesligamentoMes;

    dadosIniciais.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    renderizarTabela();
    salvarNoNavegador();
    renderizarGerenciadorDuplicidades();
    alert('Cadastros unificados com sucesso.');
}

function abrirModalJustificativas() {
    cancelarEdicaoJustificativa();
    renderizarListaJustificativas();
    document.getElementById('modalJustificativas').classList.add('show');
    setTimeout(() => document.getElementById('novaSigla').focus(), 100);
}

function gerarPaletaExcel() {
    const misturar = (hex, alvo, fator) => {
        const valores = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
        const destino = alvo === "branco" ? 255 : 0;
        return "#" + valores.map(v => Math.round(v + (destino - v) * fator).toString(16).padStart(2, "0")).join("");
    };
    const cores = [];
    ["#000000", "#262626", "#404040", "#595959", "#737373", "#808080", "#A6A6A6", "#BFBFBF", "#D9D9D9", "#E7E6E6", "#F2F2F2", "#FFFFFF"]
        .forEach(c => cores.push(c));
    const familias = ["#C00000", "#FF0000", "#FFC000", "#FFFF00", "#92D050", "#00B050", "#00B0F0", "#0070C0", "#002060", "#7030A0", "#C000C0"];
    for (let nivel = 0; nivel < 9; nivel++) {
        familias.forEach(base => {
            let cor;
            if (nivel <= 4) cor = misturar(base, "branco", 0.82 - nivel * 0.18);
            else cor = misturar(base, "preto", (nivel - 4) * 0.16);
            cores.push(cor);
        });
    }
    return cores;
}

let paletaJustificativaAberta = null;

function fecharPaletaJustificativa() {
    if (paletaJustificativaAberta) {
        paletaJustificativaAberta.remove();
        paletaJustificativaAberta = null;
    }
}

function renderizarListaJustificativas() {
    const lista = document.getElementById('listaJustificativas');
    lista.innerHTML = '';

    if (justificativas.length === 0) {
        lista.innerHTML = '<div style="padding: 16px; text-align: center; color: var(--text-muted); font-style: italic;">Nenhuma justificativa cadastrada.</div>';
        return;
    }

    const listaOrdenada = [...justificativas].sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));

    listaOrdenada.forEach((just) => {
        const divItem = document.createElement('div');
        divItem.className = 'remove-item';
        const corBolinha = just.cor ? just.cor.bolinha : paletaCores[9].bolinha;
        const spanNome = document.createElement('span');

        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'color-dot pickable';
        dot.style.backgroundColor = corBolinha;
        dot.title = "Clique para escolher uma cor";
        dot.setAttribute('aria-label', 'Escolher cor da justificativa');

        dot.addEventListener('click', (event) => {
            event.stopPropagation();
            if (paletaJustificativaAberta && paletaJustificativaAberta.dataset.sigla === just.sigla) {
                fecharPaletaJustificativa();
                return;
            }
            fecharPaletaJustificativa();

            const paleta = document.createElement('div');
            paleta.className = 'justification-color-picker';
            paleta.dataset.sigla = just.sigla;
            paleta.setAttribute('role', 'dialog');
            paleta.setAttribute('aria-label', `Cores para ${just.descricao}`);

            const titulo = document.createElement('div');
            titulo.className = 'color-picker-title';
            titulo.textContent = 'Cores do tema';
            paleta.appendChild(titulo);

            const grade = document.createElement('div');
            grade.className = 'color-picker-grid';
            const cores = gerarPaletaExcel();
            cores.forEach((hex) => {
                const opcao = document.createElement('button');
                opcao.type = 'button';
                opcao.className = 'color-swatch';
                opcao.style.backgroundColor = hex;
                opcao.title = hex;
                opcao.setAttribute('aria-label', `Selecionar cor ${hex}`);
                if (hex.toLowerCase() === corBolinha.toLowerCase()) opcao.classList.add('selected');
                opcao.addEventListener('click', () => {
                    just.cor = gerarCorAPartirDaBolinha(hex);
                    salvarNoNavegador();
                    renderizarListaJustificativas();
                    renderizarTabela();
                    fecharPaletaJustificativa();
                });
                grade.appendChild(opcao);
            });
            paleta.appendChild(grade);

            const rodape = document.createElement('div');
            rodape.className = 'color-picker-footer';
            rodape.textContent = 'Selecione uma cor para aplicar tons correspondentes ao fundo e ao texto.';
            paleta.appendChild(rodape);

            document.body.appendChild(paleta);
            paletaJustificativaAberta = paleta;

            const rect = dot.getBoundingClientRect();
            const largura = paleta.offsetWidth;
            const altura = paleta.offsetHeight;
            let left = Math.min(rect.left, window.innerWidth - largura - 12);
            let top = rect.bottom + 8;
            if (top + altura > window.innerHeight - 12) top = Math.max(12, rect.top - altura - 8);
            paleta.style.left = `${Math.max(12, left)}px`;
            paleta.style.top = `${top}px`;

            const fecharFora = (ev) => {
                if (!paleta.contains(ev.target) && ev.target !== dot) {
                    fecharPaletaJustificativa();
                    document.removeEventListener('pointerdown', fecharFora, true);
                    document.removeEventListener('keydown', fecharEsc);
                }
            };
            const fecharEsc = (ev) => {
                if (ev.key === 'Escape') {
                    fecharPaletaJustificativa();
                    document.removeEventListener('pointerdown', fecharFora, true);
                    document.removeEventListener('keydown', fecharEsc);
                }
            };
            setTimeout(() => {
                document.addEventListener('pointerdown', fecharFora, true);
                document.addEventListener('keydown', fecharEsc);
            }, 0);
        });

        spanNome.appendChild(dot);
        const textoJust = document.createElement('span');
        textoJust.innerHTML = `<strong style="display:inline-block; width: 30px;">${just.sigla}</strong> - ${just.descricao}`;
        spanNome.appendChild(textoJust);

        const divAcoes = document.createElement('div');
        divAcoes.className = 'action-buttons';

        const btnEditar = document.createElement('button');
        btnEditar.className = 'btn-icon edit';
        btnEditar.innerHTML = `<svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>`;
        btnEditar.title = "Editar";
        btnEditar.onclick = () => editarJustificativa(just.sigla);

        const btnLixeira = document.createElement('button');
        btnLixeira.className = 'btn-icon danger';
        btnLixeira.innerHTML = `<svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>`;
        btnLixeira.title = "Remover";
        btnLixeira.onclick = () => solicitarConfirmacaoRemocaoJustificativa(just);

        divAcoes.appendChild(btnEditar);
        divAcoes.appendChild(btnLixeira);
        const linhaPrincipal = document.createElement('div');
        linhaPrincipal.className = 'justification-item-main';
        linhaPrincipal.appendChild(spanNome);
        linhaPrincipal.appendChild(divAcoes);
        divItem.appendChild(linhaPrincipal);
        lista.appendChild(divItem);
    });
}

function salvarJustificativa() {
    const inputSigla = document.getElementById('novaSigla');
    const inputDesc = document.getElementById('novaJustificativa');

    const sigla = inputSigla.value.trim().toUpperCase();
    const descricao = inputDesc.value.trim();

    if (!sigla || !descricao) {
        alert("Por favor, preencha a Sigla e a Descrição.");
        return;
    }

    if (indexEdicaoJustificativa === null) {
        if (justificativas.some(j => j.sigla === sigla)) {
            alert("Esta Sigla já está em uso. Escolha outra.");
            return;
        }
        const novaCor = obterNovaCor(null);
        justificativas.push({ sigla: sigla, descricao: descricao, cor: novaCor });
    } else {
        if (justificativas.some((j, idx) => j.sigla === sigla && idx !== indexEdicaoJustificativa)) {
            alert("Esta Sigla já está em uso por outra justificativa.");
            return;
        }
        justificativas[indexEdicaoJustificativa].sigla = sigla;
        justificativas[indexEdicaoJustificativa].descricao = descricao;
    }

    cancelarEdicaoJustificativa();
    renderizarListaJustificativas();
    renderizarTabela();
    salvarNoNavegador();
}

function editarJustificativa(sigla) {
    const index = justificativas.findIndex(j => j.sigla === sigla);
    if (index === -1) return;

    indexEdicaoJustificativa = index;

    document.getElementById('novaSigla').value = justificativas[index].sigla;
    document.getElementById('novaJustificativa').value = justificativas[index].descricao;

    document.getElementById('btnSalvarJust').textContent = "Salvar Alterações";
    document.getElementById('btnSalvarJust').className = "btn btn-warning";
    document.getElementById('btnCancelarEdicao').style.display = "inline-flex";

    document.getElementById('novaSigla').focus();
}

function cancelarEdicaoJustificativa() {
    indexEdicaoJustificativa = null;
    document.getElementById('novaSigla').value = '';
    document.getElementById('novaJustificativa').value = '';

    document.getElementById('btnSalvarJust').textContent = "Adicionar";
    document.getElementById('btnSalvarJust').className = "btn btn-primary";
    document.getElementById('btnCancelarEdicao').style.display = "none";
}

function solicitarConfirmacaoRemocaoJustificativa(just) {
    justificativaParaRemoverIndex = justificativas.findIndex(j => j.sigla === just.sigla);
    if (justificativaParaRemoverIndex === -1) return;

    const textoConfirmacao = document.getElementById('textoConfirmacaoJustificativa');
    textoConfirmacao.innerHTML = `Tem certeza que deseja remover a justificativa <strong>"${just.sigla} - ${just.descricao}"</strong>? <br><br><span style="color: var(--danger); font-weight: bold;">Esta ação é irreversível.</span>`;

    fecharModal('modalJustificativas');
    document.getElementById('modalConfirmarRemocaoJustificativa').classList.add('show');
}

function confirmarRemocaoJustificativa() {
    if (justificativaParaRemoverIndex !== null) {
        justificativas.splice(justificativaParaRemoverIndex, 1);
        justificativaParaRemoverIndex = null;

        salvarNoNavegador();
        fecharModal('modalConfirmarRemocaoJustificativa');
        abrirModalJustificativas();
    }
}

function fecharModal(id) {
    document.getElementById(id).classList.remove('show');
}

function configurarEventosGlobais() {
    document.addEventListener('click', (e) => {
        if (!menuDropdown.contains(e.target)) fecharMenu();
    });

    window.addEventListener('scroll', fecharMenu, true);
    document.addEventListener('keydown', (e) => {
        if (e.key === "Escape") fecharMenu();
    });

    // Enter confirma a ação da janela aberta (somente quando o foco está em um campo de digitação)
    const acoesEnter = {
        modalEditarData: () => salvarDataInline(),
        modalEditarTipo: () => salvarTipoInline(),
        modalAdicionar: () => salvarNovoIrmao(),
        modalEditarNomeIrmao: () => salvarNomeEditadoIrmao(),
        modalConfirmarRemocao: () => confirmarRemocao(),
        modalEditarSaida: () => salvarSaidaEditada()
    };
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing || e.repeat || e.shiftKey) return;
        if (!e.target || e.target.tagName !== 'INPUT') return;
        const modal = e.target.closest('.modal-overlay.show');
        const acao = modal && acoesEnter[modal.id];
        if (!acao) return;
        e.preventDefault();
        acao();
    });
}

function abrirMenu(celula) {
    celulaAtiva = celula;
    const rect = celula.getBoundingClientRect();

    menuDropdown.innerHTML = '';

    justificativas.forEach(just => {
        const item = document.createElement('div');
        item.className = 'menu-item';

        const corBolinha = just.cor ? just.cor.bolinha : paletaCores[9].bolinha;

        item.innerHTML = `<span class="color-dot" style="background-color: ${corBolinha};"></span> <strong>${just.sigla}</strong> - ${just.descricao}`;

        item.onclick = function() {
            if (celulaAtiva) {
                const rowIndex = parseInt(celulaAtiva.dataset.row);
                const colIndex = parseInt(celulaAtiva.dataset.col);
                const dataRef = datas[colIndex];
                if (!dataRef) { fecharMenu(); return; }

                dadosIniciais[rowIndex].presencas[dataRef] = just.sigla;

                celulaAtiva.textContent = just.sigla;
                aplicarCorCelula(celulaAtiva, just.sigla);

                atualizarTodosPercentuais();
                salvarNoNavegador();
                fecharMenu();
            }
        };
        menuDropdown.appendChild(item);
    });

    const itemLimpar = document.createElement('div');
    itemLimpar.className = 'menu-item';
    itemLimpar.style.color = '#94a3b8';
    itemLimpar.style.borderTop = '1px solid var(--border)';
    itemLimpar.style.marginTop = '4px';
    itemLimpar.style.borderRadius = '0 0 4px 4px';
    itemLimpar.innerHTML = `<span class="color-dot dot-empty"></span> Limpar (Vazio)`;

    itemLimpar.onclick = function() {
        if (celulaAtiva) {
            const rowIndex = parseInt(celulaAtiva.dataset.row);
            const colIndex = parseInt(celulaAtiva.dataset.col);
            const dataRef = datas[colIndex];
            if (!dataRef) { fecharMenu(); return; }

            delete dadosIniciais[rowIndex].presencas[dataRef];

            celulaAtiva.textContent = "";
            aplicarCorCelula(celulaAtiva, "");

            atualizarTodosPercentuais();
            salvarNoNavegador();
            fecharMenu();
        }
    };
    menuDropdown.appendChild(itemLimpar);

    let topPos = rect.bottom + 4;
    let leftPos = rect.left;

    if (leftPos + 160 > window.innerWidth) leftPos = window.innerWidth - 170;
    if (topPos + 250 > window.innerHeight) topPos = rect.top - 250;

    menuDropdown.style.top = `${topPos}px`;
    menuDropdown.style.left = `${leftPos}px`;
    menuDropdown.classList.add('show');
}

function fecharMenu() {
    menuDropdown.classList.remove('show');
    celulaAtiva = null;
}

function normalizarTexto(texto) {
    return String(texto || "")
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function obterClassificacaoJustificativa(sigla) {
    if (!sigla) return "informativa";

    const just = justificativas.find(
        j => normalizarTexto(j.sigla) === normalizarTexto(sigla)
    );

    if (!just || !just.descricao) return "informativa";

    const descricao = normalizarTexto(just.descricao);

    if (descricao === "presente") return "presente";
    if (descricao === "falta") return "falta";
    if (descricao === "ausente") return "ausente";

    return "informativa";
}

function atualizarTodosPercentuais() {
    const datasDaPagina = new Map();
    (Array.isArray(datas) ? datas : []).forEach(data => {
        const dataRef = String(data || '').trim();
        if (!dataRef) return;
        const chave = normalizarChaveData(dataRef);
        if (!datasDaPagina.has(chave)) datasDaPagina.set(chave, dataRef);
    });
    const datasConsideradas = [...datasDaPagina.values()];

    dadosIniciais.forEach((irmao, rowIndex) => {
        let totalPresencas = 0;
        let totalFaltasAusencias = 0;
        const historico = irmao.presencas || {};

        datasConsideradas.forEach(dataRef => {
            if (!membroEstaAtivoNaData(irmao, dataRef)) return;
            const valor = historico[dataRef];
            const classificacao = obterClassificacaoJustificativa(valor);

            if (classificacao === "presente") {
                totalPresencas++;
            } else if (
                classificacao === "falta" ||
                classificacao === "ausente"
            ) {
                totalFaltasAusencias++;
            }
        });

        const totalConsiderado = totalPresencas + totalFaltasAusencias;
        const percentual = totalConsiderado > 0
            ? Math.round((totalPresencas / totalConsiderado) * 100)
            : 0;

        const tdPerc = document.getElementById(`perc-${rowIndex}`);
        if (tdPerc) {
            tdPerc.textContent = totalConsiderado > 0 ? percentual + "%" : "—";
            tdPerc.style.color = percentual < 100 ? "#dc2626" : "var(--primary)";
        }
    });
}

function exportarJustificativas() {
    const arquivo = {
        tipo: "justificativas-presenca",
        versao: 1,
        justificativas: justificativas.map(j => ({
            sigla: j.sigla,
            descricao: j.descricao,
            cor: j.cor || obterNovaCor(j.sigla)
        }))
    };
    const blob = new Blob([JSON.stringify(arquivo, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const hoje = new Date();
    const dataArquivo = [String(hoje.getDate()).padStart(2, "0"), String(hoje.getMonth() + 1).padStart(2, "0"), hoje.getFullYear()].join("-");
    link.href = url;
    link.download = `justificativas_${dataArquivo}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function importarJustificativas(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const conteudo = JSON.parse(e.target.result);
            const lista = Array.isArray(conteudo) ? conteudo : conteudo.justificativas;
            if (!Array.isArray(lista)) {
                throw new Error("O arquivo não contém uma lista válida de justificativas.");
            }

            const siglas = new Set();
            const justificativasImportadas = lista.map((item, indice) => {
                if (!item || typeof item !== "object") throw new Error(`Item ${indice + 1} inválido.`);
                const sigla = String(item.sigla || "").trim().toUpperCase();
                const descricao = String(item.descricao || "").trim();
                if (!sigla || !descricao) throw new Error(`A justificativa ${indice + 1} precisa ter sigla e descrição.`);
                if (siglas.has(sigla)) throw new Error(`A sigla "${sigla}" está repetida no arquivo.`);
                siglas.add(sigla);

                let cor = item.cor;
                const hexValido = valor => typeof valor === "string" && /^#[0-9a-fA-F]{6}$/.test(valor);
                if (!cor || !hexValido(cor.fundo) || !hexValido(cor.texto) || !hexValido(cor.bolinha)) {
                    cor = obterNovaCor(sigla);
                } else {
                    cor = { fundo: cor.fundo, texto: cor.texto, bolinha: cor.bolinha };
                }
                return { sigla, descricao, cor };
            });

            const confirmar = confirm(`O arquivo contém ${justificativasImportadas.length} justificativa(s). A importação substituirá todas as justificativas atualmente cadastradas. Deseja continuar?`);
            if (!confirmar) return;

            justificativas = justificativasImportadas;
            cancelarEdicaoJustificativa();
            salvarNoNavegador();
            renderizarListaJustificativas();
            renderizarTabela();
            alert("Justificativas importadas com sucesso!");
        } catch (error) {
            alert(`Não foi possível importar as justificativas: ${error.message || "arquivo inválido"}`);
            console.error("Erro ao importar justificativas:", error);
        } finally {
            event.target.value = '';
        }
    };
    reader.onerror = function() {
        alert("Não foi possível ler o arquivo selecionado.");
        event.target.value = '';
    };
    reader.readAsText(file, "UTF-8");
}

function exportarBackup() {
    const backup = montarPayloadDadosPrivados();
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup, null, 2));
    const downloadAnchorNode = document.createElement('a');

    const hoje = new Date();
    const dataArquivo = [
        String(hoje.getDate()).padStart(2, "0"),
        String(hoje.getMonth() + 1).padStart(2, "0"),
        hoje.getFullYear()
    ].join("-");

    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `backup_presenca_${dataArquivo}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
}

function aplicarConteudoImportado(conteudo) {
    const chavesPreservadas = {
        githubOwner: config.githubOwner,
        githubRepo: config.githubRepo,
        githubBranch: config.githubBranch,
        githubPath: config.githubPath,
        githubToken: config.githubToken,
        autoSyncNuvem: config.autoSyncNuvem
    };

    if (Array.isArray(conteudo)) {
        dadosIniciais = conteudo;
    } else if (conteudo && Array.isArray(conteudo.irmaos)) {
        dadosIniciais = conteudo.irmaos;
        if (conteudo.config) {
            config = { ...conteudo.config, ...chavesPreservadas };
        }
        if (Array.isArray(conteudo.justificativas)) {
            justificativas = conteudo.justificativas.map(j => {
                if (typeof j === 'string') {
                    const sigla = j.charAt(0).toUpperCase();
                    const desc = j.replace(/\s*\(.*?\)\s*/g, '');
                    return { sigla, descricao: desc, cor: obterNovaCor() };
                }
                if (!j.cor) j.cor = obterNovaCor();
                return j;
            });
        }
    } else {
        throw new Error("Formato inválido");
    }

    garantirIdsIrmaos();
    calcularDatasManuais();
    dadosIniciais.forEach(irmao => {
        if (Array.isArray(irmao.presencas)) {
            const novoFormato = {};
            irmao.presencas.forEach((val, index) => {
                if (val && datas[index]) {
                    novoFormato[datas[index]] = val;
                }
            });
            irmao.presencas = novoFormato;
        } else if (!irmao.presencas || typeof irmao.presencas !== 'object') {
            irmao.presencas = {};
        }
    });
}

function importarBackup(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const conteudo = JSON.parse(e.target.result);
            aplicarConteudoImportado(conteudo);
            recalcularEstruturaTabela();
            salvarNoNavegador();
            alert("Backup importado com sucesso!");
            event.target.value = '';
        } catch (error) {
            alert("Erro ao importar o arquivo. Certifique-se de que é um backup válido.");
            console.error(error);
        }
    };
    reader.readAsText(file);
}

// Seleção de colunas em lote
let modoSelecaoColunas = false;
let colunasSelecionadas = new Set();
let ultimoCliqueColuna = null;

function posicaoGlobal(indiceColuna) {
    return paginaAtual * 12 + indiceColuna;
}

function colunaEstaSelecionada(indiceColuna) {
    return colunasSelecionadas.has(posicaoGlobal(indiceColuna));
}

function alternarModoSelecaoColunas() {
    modoSelecaoColunas = !modoSelecaoColunas;
    const btn = document.getElementById('btnSelecionarColunas');
    if (modoSelecaoColunas) {
        document.body.classList.add('modo-selecao-colunas');
        if (btn) {
            btn.classList.add('btn-primary');
            btn.classList.remove('btn-outline');
            btn.innerHTML = '✕ Encerrar seleção';
        }
    } else {
        cancelarSelecaoColunas();
    }
    configurarCabecalho();
    renderizarTabela();
}

function cancelarSelecaoColunas() {
    modoSelecaoColunas = false;
    colunasSelecionadas.clear();
    ultimoCliqueColuna = null;
    document.body.classList.remove('modo-selecao-colunas');
    const btn = document.getElementById('btnSelecionarColunas');
    if (btn) {
        btn.classList.remove('btn-primary');
        btn.classList.add('btn-outline');
        btn.innerHTML = `<svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg> Selecionar colunas`;
    }
    atualizarBarraAcoesColunas();
    configurarCabecalho();
    renderizarTabela();
}

function atualizarBarraAcoesColunas() {
    const barra = document.getElementById('barraAcoesColunas');
    const info = document.getElementById('infoSelecaoColunas');
    if (!barra || !info) return;

    const n = colunasSelecionadas.size;
    if (!modoSelecaoColunas || n === 0) {
        barra.style.display = 'none';
        return;
    }
    barra.style.display = 'flex';
    const plural = n === 1 ? 'coluna selecionada' : 'colunas selecionadas';
    info.textContent = `${n} ${plural}`;

    const posicoes = [...colunasSelecionadas].sort((a, b) => a - b);
    const podeEsq = posicoes[0] > 0;
    const btnEsq = document.getElementById('btnMoverBlocoEsq');
    const btnDir = document.getElementById('btnMoverBlocoDir');
    if (btnEsq) btnEsq.disabled = !podeEsq;
    if (btnDir) btnDir.disabled = false;
}

function alternarSelecaoColuna(indiceColuna, comShift) {
    const pos = posicaoGlobal(indiceColuna);

    if (comShift && ultimoCliqueColuna !== null) {
        const inicio = Math.min(ultimoCliqueColuna, pos);
        const fim = Math.max(ultimoCliqueColuna, pos);
        const basePagina = paginaAtual * 12;
        for (let p = inicio; p <= fim; p++) {
            if (p >= basePagina && p < basePagina + 12) colunasSelecionadas.add(p);
        }
    } else {
        if (colunasSelecionadas.has(pos)) colunasSelecionadas.delete(pos);
        else colunasSelecionadas.add(pos);
        ultimoCliqueColuna = pos;
    }
    configurarCabecalho();
    renderizarTabela();
    atualizarBarraAcoesColunas();
}

function selecionarTodasDaPagina() {
    const base = paginaAtual * 12;
    for (let i = 0; i < 12; i++) colunasSelecionadas.add(base + i);
    configurarCabecalho();
    renderizarTabela();
    atualizarBarraAcoesColunas();
}

function limparSelecaoDaPagina() {
    const base = paginaAtual * 12;
    for (let i = 0; i < 12; i++) colunasSelecionadas.delete(base + i);
    configurarCabecalho();
    renderizarTabela();
    atualizarBarraAcoesColunas();
}

function salvarSnapshotParaDesfazer() {
    ultimaMovimentacaoColuna = {
        config: JSON.parse(JSON.stringify(config)),
        presencas: dadosIniciais.map(i => ({
            id: String(i.id),
            presencas: JSON.parse(JSON.stringify(i.presencas || {}))
        }))
    };
    const btnDesfazer = document.getElementById('btnDesfazerMovimentacao');
    if (btnDesfazer) btnDesfazer.style.display = 'inline-flex';
}

function moverBlocoSelecionado(direcao) {
    if (colunasSelecionadas.size === 0) return;
    salvarPaginaAtualNaConfig();

    const posicoes = [...colunasSelecionadas].sort((a, b) => a - b);
    const primeiro = posicoes[0];
    const ultimo = posicoes[posicoes.length - 1];

    const alvoBorda = direcao === 1 ? ultimo + 1 : primeiro - 1;

    if (alvoBorda < 0) {
        alert('O bloco já está no início dos registros.');
        return;
    }

    const slotBorda = obterSlotColuna(alvoBorda);
    if (slotBorda.data || slotBorda.tipo) {
        const rotulo = slotBorda.data
            ? `${slotBorda.data}${slotBorda.tipo ? ' (' + slotBorda.tipo + ')' : ''}`
            : (slotBorda.tipo ? `(${slotBorda.tipo})` : 'coluna ocupada');
        const paginaBloqueio = slotBorda.indicePagina + 1;
        const colBloqueio = slotBorda.indiceColuna + 1;
        alert(`Não é possível mover: a coluna de destino está ocupada por ${rotulo} (página ${paginaBloqueio}, coluna ${colBloqueio}). Libere esse espaço primeiro.`);
        return;
    }

    const vazias = posicoes.filter(p => !obterSlotColuna(p).data);
    if (vazias.length > 0) {
        alert('Há colunas selecionadas sem data. Preencha-as ou desmarque antes de mover.');
        return;
    }

    salvarSnapshotParaDesfazer();

    const conteudoBloco = posicoes.map(p => {
        const s = obterSlotColuna(p);
        return { posicao: p, data: s.data, tipo: s.tipo };
    });

    posicoes.forEach(p => gravarSlotColuna(obterSlotColuna(p), '', ''));

    conteudoBloco.forEach(item => {
        const destino = obterSlotColuna(item.posicao + direcao);
        gravarSlotColuna(destino, item.data, item.tipo);
    });

    colunasSelecionadas = new Set(posicoes.map(p => p + direcao));

    const novaPrimeira = Math.min(...colunasSelecionadas);
    paginaAtual = Math.floor(novaPrimeira / 12);
    config.paginaAtual = paginaAtual;

    recalcularEstruturaTabela();
    salvarNoNavegador();
    atualizarBarraAcoesColunas();
}

function contarLancamentosDasColunas(posicoes) {
    let total = 0;
    posicoes.forEach(p => {
        const slot = obterSlotColuna(p);
        if (!slot.data) return;
        dadosIniciais.forEach(irmao => {
            if (irmao.presencas && irmao.presencas[slot.data]) total++;
        });
    });
    return total;
}

function limparPresencasSelecionadas() {
    if (colunasSelecionadas.size === 0) return;
    const posicoes = [...colunasSelecionadas].sort((a, b) => a - b);
    const total = contarLancamentosDasColunas(posicoes);
    const nCol = posicoes.length;

    if (total === 0) {
        alert(`Não há lançamentos de presença nas ${nCol} coluna(s) selecionada(s).`);
        return;
    }

    const msg = `Apagar ${total} lançamento(s) em ${nCol} coluna(s)?\n\nAs datas e siglas das colunas serão mantidas.`;
    if (!confirm(msg)) return;

    salvarSnapshotParaDesfazer();

    posicoes.forEach(p => {
        const slot = obterSlotColuna(p);
        if (!slot.data) return;
        dadosIniciais.forEach(irmao => {
            if (irmao.presencas && Object.prototype.hasOwnProperty.call(irmao.presencas, slot.data)) {
                delete irmao.presencas[slot.data];
            }
        });
    });

    renderizarTabela();
    salvarNoNavegador();
    atualizarBarraAcoesColunas();
}

function limparColunasInteiras() {
    if (colunasSelecionadas.size === 0) return;
    const posicoes = [...colunasSelecionadas].sort((a, b) => a - b);
    const total = contarLancamentosDasColunas(posicoes);
    const nCol = posicoes.length;

    const msg = total > 0
        ? `Apagar ${total} lançamento(s) e esvaziar ${nCol} coluna(s) inteira(s) (data + sigla)?`
        : `Esvaziar ${nCol} coluna(s) selecionada(s) (data + sigla)? Não há lançamentos de presença nelas.`;
    if (!confirm(msg)) return;

    salvarSnapshotParaDesfazer();

    posicoes.forEach(p => {
        const slot = obterSlotColuna(p);
        if (slot.data) {
            dadosIniciais.forEach(irmao => {
                if (irmao.presencas && Object.prototype.hasOwnProperty.call(irmao.presencas, slot.data)) {
                    delete irmao.presencas[slot.data];
                }
            });
        }
        gravarSlotColuna(slot, '', '');
    });

    recalcularEstruturaTabela();
    salvarNoNavegador();
    atualizarBarraAcoesColunas();
}


// ---------------------------------------------------------------------
// Compartilhar lista em PDF (smartphone)
// Gera o mesmo conteúdo que seria impresso (página atual, 12 datas) em um PDF
// criado no próprio aparelho, sem bibliotecas externas, e abre o menu de
// compartilhamento do sistema (WhatsApp, e-mail, etc.).
// ---------------------------------------------------------------------
function pdfTexto(s) {
    const mapa = { '—': '\x97', '–': '\x96', '…': '\x85', '•': '\x95', '“': '\x93', '”': '\x94', '‘': '\x91', '’': '\x92' };
    return String(s == null ? '' : s)
        .replace(/[—–…•“”‘’]/g, c => mapa[c])
        .replace(/[^\x20-\xFF]/g, '?')
        .replace(/[\\()]/g, '\\$&');
}

function pdfCor(css, padrao) {
    const m = String(css || '').match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/);
    if (!m) return padrao || null;
    if (m[4] !== undefined && parseFloat(m[4]) === 0) return padrao || null;
    return [m[1], m[2], m[3]].map(v => (Number(v) / 255).toFixed(3));
}

function pdfLarguraTexto(texto, tamanho, negrito) {
    // Estimativa por tipo de caractere (Helvetica): maiúsculas e "m/w" são mais largas
    let em = 0;
    for (const c of String(texto)) {
        if (/[A-ZÀ-ÝÇ]/.test(c)) em += 0.70;
        else if (/[0-9]/.test(c)) em += 0.556;
        else if (/[mwMW]/.test(c)) em += 0.80;
        else if (/[ijl.,:;'!|\/ ]/.test(c)) em += 0.27;
        else em += 0.53;
    }
    return em * tamanho * (negrito ? 1.07 : 1);
}

function pdfAjustar(texto, larguraMax, tamanho, negrito) {
    let t = String(texto || '').replace(/\s+/g, ' ').trim();
    if (pdfLarguraTexto(t, tamanho, negrito) <= larguraMax) return t;
    while (t.length > 1 && pdfLarguraTexto(t + '...', tamanho, negrito) > larguraMax) t = t.slice(0, -1);
    return t.trimEnd() + '...';
}

function gerarPdfLista() {
    const LARG = 842, ALT = 595, M = 22;
    const FONTE = 10.5; // 14px da impressão = 10,5pt
    const wNum = 22, wPerc = 46, wNome = 176;
    const wData = (LARG - 2 * M - wNum - wNome - wPerc) / 12;
    const altCab = 28, topoConteudo = 38;
    const altLinha = 15.5;
    const baseLinha = tam => altLinha / 2 + tam * 0.35; // centraliza o texto na linha

    // Lê o conteúdo diretamente da tabela (todas as 12 colunas, inclusive as ocultas no celular)
    const titulo = (document.getElementById('tituloPrincipal')?.textContent || 'Lista de Presença').trim();
    const cabecalhos = [...document.querySelectorAll('#cabecalhoDatas th.date-col')].slice(0, 12).map(th => ({
        data: (th.querySelector('span')?.textContent || '').trim(),
        tipo: (th.querySelector('.type-col')?.textContent || '').trim().replace(/^---$/, '')
    }));
    while (cabecalhos.length < 12) cabecalhos.push({ data: '', tipo: '' });

    const linhas = [...document.querySelectorAll('#corpoTabela tr')].map(tr => {
        const tds = [...tr.children];
        const estilo = td => td ? getComputedStyle(td) : null;
        return {
            num: tds[0]?.textContent.trim() || '',
            nome: tds[1]?.textContent.trim() || '',
            celulas: tds.slice(2, 14).map(td => ({
                texto: td.textContent.trim(),
                fundo: pdfCor(estilo(td)?.backgroundColor),
                cor: pdfCor(estilo(td)?.color, ['0.118', '0.161', '0.231'])
            })),
            perc: tds[14]?.textContent.trim() || ''
        };
    });

    const porPagina = Math.max(1, Math.floor((ALT - 2 * M - topoConteudo - altCab) / altLinha));
    const grupos = [];
    for (let i = 0; i < Math.max(1, linhas.length); i += porPagina) grupos.push(linhas.slice(i, i + porPagina));

    const paginasPdf = grupos.map((grupo, indice) => {
        const c = [];
        const texto = (x, yBase, s, tam, negrito, cor, alinhamento, largura) => {
            const t = pdfTexto(s);
            if (!t) return;
            let xx = x;
            const lw = pdfLarguraTexto(s, tam, negrito);
            if (alinhamento === 'c') xx = x + (largura - lw) / 2;
            c.push(`BT /${negrito ? 'F2' : 'F1'} ${tam} Tf ${(cor || ['0.118', '0.161', '0.231']).join(' ')} rg ${xx.toFixed(2)} ${yBase.toFixed(2)} Td (${t}) Tj ET`);
        };
        const retangulo = (x, yTopo, w, h, fundo, borda) => {
            if (fundo) c.push(`${fundo.join(' ')} rg ${x.toFixed(2)} ${(yTopo - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
            if (borda) c.push(`0.80 0.84 0.88 RG 0.5 w ${x.toFixed(2)} ${(yTopo - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
        };

        // Título
        texto(M, ALT - M - 11, titulo, FONTE, false, ['0.31', '0.275', '0.898'], 'c', LARG - 2 * M);
        texto(M, ALT - M - 24, `Página ${paginaAtual + 1}` + (grupos.length > 1 ? ` (${indice + 1}/${grupos.length})` : ''), FONTE, false, ['0.39', '0.45', '0.55'], 'c', LARG - 2 * M);

        // Cabeçalho da tabela
        let y = ALT - M - topoConteudo;
        let x = M;
        const cinza = ['0.945', '0.961', '0.976'];
        retangulo(x, y, wNum, altCab, cinza, true); texto(x, y - 17, '#', FONTE, false, ['0.39', '0.45', '0.55'], 'c', wNum); x += wNum;
        retangulo(x, y, wNome, altCab, cinza, true); texto(x + 5, y - 17, 'Nome', FONTE, false, ['0.39', '0.45', '0.55']); x += wNome;
        cabecalhos.forEach(h => {
            retangulo(x, y, wData, altCab, cinza, true);
            texto(x, y - 11, h.data || '---', FONTE, false, null, 'c', wData);
            texto(x, y - 23, pdfAjustar(h.tipo, wData - 2, 9, false), 9, false, ['0.2', '0.25', '0.33'], 'c', wData);
            x += wData;
        });
        retangulo(x, y, wPerc, altCab, cinza, true); texto(x, y - 17, 'Presença', FONTE, false, ['0.39', '0.45', '0.55'], 'c', wPerc);
        y -= altCab;

        // Linhas
        grupo.forEach(l => {
            x = M;
            retangulo(x, y, wNum, altLinha, null, true); texto(x, y - baseLinha(FONTE), l.num, FONTE, false, ['0.58', '0.64', '0.72'], 'c', wNum); x += wNum;
            retangulo(x, y, wNome, altLinha, null, true); texto(x + 5, y - baseLinha(FONTE), pdfAjustar(l.nome, wNome - 10, FONTE, true), FONTE, true); x += wNome; /* somente o nome em negrito */
            l.celulas.forEach(cel => {
                retangulo(x, y, wData, altLinha, cel.fundo, true);
                texto(x, y - baseLinha(FONTE), cel.texto, FONTE, false, cel.cor, 'c', wData);
                x += wData;
            });
            retangulo(x, y, wPerc, altLinha, ['0.973', '0.98', '0.988'], true);
            texto(x, y - baseLinha(FONTE), l.perc, FONTE, false, ['0.31', '0.275', '0.898'], 'c', wPerc);
            y -= altLinha;
        });
        return c.join('\n');
    });

    // Monta o arquivo PDF (objetos: 1 catálogo, 2 páginas, 3-4 fontes, depois página+conteúdo)
    const objetos = [];
    const nPag = paginasPdf.length;
    objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objetos[2] = `<< /Type /Pages /Kids [${paginasPdf.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${nPag} >>`;
    objetos[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objetos[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    paginasPdf.forEach((conteudo, i) => {
        objetos[5 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARG} ${ALT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`;
        objetos[6 + i * 2] = `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`;
    });
    let pdf = '%PDF-1.4\n';
    const offsets = [];
    for (let i = 1; i < objetos.length; i++) {
        offsets[i] = pdf.length;
        pdf += `${i} 0 obj\n${objetos[i]}\nendobj\n`;
    }
    const xref = pdf.length;
    pdf += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`;
    for (let i = 1; i < objetos.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objetos.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xFF;
    return bytes;
}

async function compartilharListaPdf() {
    const titulo = (document.getElementById('tituloPrincipal')?.textContent || 'Lista de Presença').trim();
    const nomeArquivo = `${titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'lista-presenca'}-pagina-${paginaAtual + 1}.pdf`;
    let arquivo;
    try {
        arquivo = new File([gerarPdfLista()], nomeArquivo, { type: 'application/pdf' });
    } catch (erro) {
        console.error('Falha ao gerar o PDF:', erro);
        alert('Não foi possível gerar o PDF.');
        return;
    }

    try {
        if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
            await navigator.share({ files: [arquivo], title: titulo });
            return;
        }
    } catch (erro) {
        if (erro && erro.name === 'AbortError') return; // usuário fechou o menu de compartilhar
        console.warn('Compartilhamento indisponível, baixando o arquivo:', erro);
    }

    // Alternativa: navegador sem suporte a compartilhar arquivos → baixa o PDF
    const url = URL.createObjectURL(arquivo);
    const a = document.createElement('a');
    a.href = url; a.download = nomeArquivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    alert('Este navegador não permite compartilhar arquivos diretamente. O PDF foi baixado; abra-o e compartilhe pelo seu aplicativo de arquivos.');
}

// Menu recolhível (smartphone): mostra só o essencial até o usuário pedir as ações
function alternarMenuMobile(forcarAberto) {
    const painel = document.getElementById('toolbarActions');
    const btn = document.getElementById('btnMenuMobile');
    if (!painel || !btn) return;
    const abrir = typeof forcarAberto === 'boolean' ? forcarAberto : !painel.classList.contains('aberto');
    painel.classList.toggle('aberto', abrir);
    btn.setAttribute('aria-expanded', String(abrir));
    const rotulo = document.getElementById('rotuloMenuMobile');
    if (rotulo) rotulo.textContent = abrir ? 'Fechar' : 'Menu';
}

document.addEventListener('DOMContentLoaded', () => {
    atualizarBarraAcoesColunas();

    // Ao escolher uma ação no menu do celular, recolhe o menu para liberar a tela
    const painel = document.getElementById('toolbarActions');
    if (painel) {
        painel.addEventListener('click', (e) => {
            if (e.target.closest('button, label.btn')) alternarMenuMobile(false);
        });
    }
    // Ao voltar para uma tela larga, o menu volta ao normal
    window.matchMedia('(min-width: 701px)').addEventListener('change', (ev) => {
        if (ev.matches) alternarMenuMobile(false);
        atualizarNavegacaoPaginas();
    });
});

window.addEventListener('online', () => {
    if (backupPendenteOffline && nuvemConfigurada()) enviarBackupNuvem();
});
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') descarregarBackupPendente();
    else if (Date.now() - ultimaVerificacaoRemota > 30000) verificarAtualizacaoRemota();
});
window.addEventListener('pagehide', descarregarBackupPendente);

window.onload = init;
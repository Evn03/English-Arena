/* English Arena — Supabase client and global authentication guard */
(() => {
  const c = window.EA_CONFIG || {};
  const configured = Boolean(c.SUPABASE_URL && c.SUPABASE_PUBLISHABLE_KEY && window.supabase?.createClient);
  const client = configured ? window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_PUBLISHABLE_KEY) : null;
  const authPage = location.pathname.split('/').pop().toLowerCase() === 'auth.html';
  const getCurrentPage = () => location.pathname.split('/').pop() + location.search + location.hash;
  const getSafeNext = () => {
    const next = new URLSearchParams(location.search).get('next') || 'index.html';
    return /^[a-zA-Z0-9_-]+\.html(?:[?#].*)?$/.test(next) && next !== 'auth.html' ? next : 'index.html';
  };

  // Prevent protected page content from flashing before the session is checked.
  if (!authPage) document.documentElement.style.visibility = 'hidden';

  window.EA = {
    configured, client,
    async requireUser() {
      if (!configured) throw new Error('Supabase не настроен. Проверьте config.js и загрузку supabase-js.');
      const { data, error } = await client.auth.getUser();
      if (error) throw error;
      if (!data.user) {
        const next = encodeURIComponent(getCurrentPage());
        location.replace('auth.html?next=' + next);
        throw new Error('Требуется авторизация');
      }
      return data.user;
    },
    async getProfile(userId) {
      const { data, error } = await client.from('players')
        .select('id, auth_user_id, name, email, rank_id, english_level, created_at, ranks(name)')
        .eq('auth_user_id', userId).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Профиль игрока не найден. Выполните исходные миграции и supabase_v2_migration.sql в SQL Editor.');
      return data;
    },
    async leaderboard(limit=10, scope='global', level=null) {
      const { data, error } = await client.rpc('get_leaderboard', { p_limit: limit, p_scope: scope, p_level: level });
      if (error) throw error;
      return data || [];
    },
    async setEnglishLevel(level) {
      const { data, error } = await client.rpc('set_my_english_level', { p_level: level });
      if (error) throw error;
      return data;
    },
    async startGame(mode) {
      const { data, error } = await client.rpc('start_game', { p_mode: mode });
      if (error) throw error;
      return data;
    },
    async submitAnswer(sessionId, questionId, optionIndex) {
      const { data, error } = await client.rpc('submit_game_answer', { p_session: sessionId, p_question_id: questionId, p_option_index: optionIndex });
      if (error) throw error;
      return data;
    },
    async finishGame(sessionId) {
      const { data, error } = await client.rpc('finish_game', { p_session: sessionId });
      if (error) throw error;
      return data;
    },
    async getMyHistory(limit=10, offset=0) {
      const { data, error } = await client.rpc('get_my_game_history', { p_limit: limit, p_offset: offset });
      if (error) throw error;
      return data || [];
    },
    async getLevelStats() {
      // Статистика единая для игрока и не зависит от выбранного уровня.
      const { data, error } = await client.rpc('get_my_rating_stats');
      if (error) throw error;
      return (data && data[0]) || {
        points: 0, tournaments_played: 0, best_tournament_score: 0,
        current_rank: 'Бронза', best_rank: 'Бронза'
      };
    },
    async logout() {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      location.replace('auth.html');
    },
    showSetupError() { this.showError(new Error('Проверьте Project URL и publishable key в config.js, а также включён ли Data API.')); },
    showError(error, target) {
      console.error(error);
      const el = target || document.createElement('p');
      el.textContent = error?.message || 'Не удалось выполнить операцию. Проверьте настройки Supabase.';
      el.style.cssText += ';color:#ef4444;font-size:14px;margin-top:10px';
      if (!target) document.body.prepend(el);
    },
    escape(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  };

  // Fail closed: any page other than auth.html requires a valid Supabase user.
  // If config/SDK is missing, protected pages still go to auth.html (which displays setup error).
  if (authPage) {
    if (!configured) return;
    client.auth.getUser().then(({ data, error }) => {
      if (error) throw error;
      if (data.user) location.replace(getSafeNext());
    }).catch(error => console.error('Ошибка проверки сессии:', error));
    return;
  }

  const redirectToAuth = () => location.replace('auth.html?next=' + encodeURIComponent(getCurrentPage()));
  if (!configured) {
    redirectToAuth();
    return;
  }
  client.auth.getUser().then(({ data, error }) => {
    if (error || !data.user) {
      redirectToAuth();
      return;
    }
    document.documentElement.style.visibility = 'visible';
  }).catch(error => {
    console.error('Ошибка проверки авторизации:', error);
    redirectToAuth();
  });
})();

/* ============ ЛОГИКА БУРГЕР-МЕНЮ ============ */
document.addEventListener('DOMContentLoaded', () => {
  const burgerBtn = document.getElementById('burgerBtn');
  const navMenu = document.getElementById('navMenu');

  if (burgerBtn && navMenu) {
    // Открытие/закрытие по клику на бургер
    burgerBtn.addEventListener('click', () => {
      burgerBtn.classList.toggle('active');
      navMenu.classList.toggle('nav--open');
      
      // Меняем aria-expanded для доступности
      const isOpen = navMenu.classList.contains('nav--open');
      burgerBtn.setAttribute('aria-expanded', isOpen);
    });

    // Закрытие меню при клике на любую ссылку внутри него
    navMenu.querySelectorAll('.nav__link').forEach(link => {
      link.addEventListener('click', () => {
        burgerBtn.classList.remove('active');
        navMenu.classList.remove('nav--open');
        burgerBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }
});
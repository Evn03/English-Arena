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
        .select('id, auth_user_id, name, email, rank_id, created_at, ranks(name)')
        .eq('auth_user_id', userId).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Профиль игрока не найден. Выполните supabase_migration.sql в SQL Editor.');
      return data;
    },
    async recordResult({mode='training', score=0, totalQuestions=0, opponentScore=null}) {
      const { data, error } = await client.rpc('record_game_result', {
        p_mode: mode, p_score: score, p_total_questions: totalQuestions, p_opponent_score: opponentScore
      });
      if (error) throw error;
      return data;
    },
    async leaderboard(limit=10) {
      const { data, error } = await client.rpc('get_leaderboard', { p_limit: limit });
      if (error) throw error;
      return data || [];
    },
    async getMyHistory(playerId) {
      const { data, error } = await client.from('rating')
        .select('id, points, last_game_mode, last_game_score, last_game_at')
        .eq('player_id', playerId).maybeSingle();
      if (error) throw error;
      if (!data || !data.last_game_mode) return [];
      return [{ points: data.last_game_score ?? 0, game_mode: data.last_game_mode, created_at: data.last_game_at }];
    },
    async getMyRating(playerId) {
      const stats = await this.getMyStats(playerId);
      return stats.points || 0;
    },
    async getMyStats(playerId) {
      const { data, error } = await client.from('rating').select('points, tournaments_played, best_tournament_score').eq('player_id', playerId).maybeSingle();
      if (error) throw error;
      return data || {points:0, tournaments_played:0, best_tournament_score:0};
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

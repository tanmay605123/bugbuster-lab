(function () {
  try {
    if (localStorage.getItem('bugbuster_theme') === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  } catch (_) {}
})();

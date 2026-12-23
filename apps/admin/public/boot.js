// Runs before the first paint so the page never flashes in the wrong theme or direction.
(function () {
  var root = document.documentElement
  try {
    var lang = localStorage.getItem('mq-panel.lang') === 'en' ? 'en' : 'ar'
    root.lang = lang
    root.dir = lang === 'ar' ? 'rtl' : 'ltr'
    root.dataset.theme = localStorage.getItem('mq-panel.theme') === 'light' ? 'light' : 'dark'
  } catch {
    root.dataset.theme = 'dark'
  }
})()

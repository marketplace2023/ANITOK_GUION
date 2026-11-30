// Apply the saved appearance before the stylesheet paints, including on login.
try {
  var preference = localStorage.getItem("animetok-theme");
  var theme = preference === "light" || preference === "dark" ? preference : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]').setAttribute("content", theme === "dark" ? "#090b12" : "#f5f5fa");
} catch (_) {}

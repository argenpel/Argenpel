const portfolioFrameScript = `(() => {
  if (window.self === window.top) return;
  document.documentElement.dataset.portfolioFrame = "true";
  document.addEventListener("submit", (event) => event.preventDefault(), true);
})();`;

export function PortfolioFrame() {
  return <script dangerouslySetInnerHTML={{ __html: portfolioFrameScript }} />;
}

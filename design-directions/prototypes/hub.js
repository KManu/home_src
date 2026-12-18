(function () {
  if (!window.gsap) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const cards = document.querySelectorAll(".card");
  gsap.from(cards, {
    y: 22,
    opacity: 0,
    duration: 0.7,
    ease: "power3.out",
    stagger: 0.055,
    clearProps: "transform,opacity"
  });
})();

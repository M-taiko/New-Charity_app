{{-- Makes the page installable as an app (Chrome / Edge: "Install"). A button
     marked `data-pwa-install hidden` appears only while the browser offers it.
     The tab and the installed app carry the Angular app's logo (its
     favicon.svg and frontend/public/icons); a changed favicon needs a new ?v= here and
     in frontend/src/index.html, browsers keep it for a year. --}}
<link rel="manifest" href="{{ route('manifest') }}">
<link rel="icon" type="image/svg+xml" href="/app/assets/brand/favicon.svg?v=3">
<link rel="apple-touch-icon" href="/app/icons/apple-touch-icon.png">
<meta name="theme-color" content="#1f2937">
<style>[data-pwa-install][hidden] { display: none !important; }</style>
<script>
    (function () {
        let offer = null;

        function showButtons() {
            document.querySelectorAll('[data-pwa-install]').forEach(function (button) {
                button.hidden = offer === null;
            });
        }

        window.addEventListener('beforeinstallprompt', function (event) {
            event.preventDefault();
            offer = event;
            showButtons();
        });
        window.addEventListener('appinstalled', function () {
            offer = null;
            showButtons();
        });
        document.addEventListener('DOMContentLoaded', showButtons);
        document.addEventListener('click', function (event) {
            if (!event.target.closest('[data-pwa-install]') || offer === null) {
                return;
            }
            const current = offer;
            offer = null; // an offer can be used once; the browser sends a new one if it is declined
            current.prompt();
            showButtons();
        });

        // only on HTTPS (or localhost): elsewhere the browser has no service workers
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', function () {
                navigator.serviceWorker.register('/sw.js').catch(function () {});
            });
        }
    })();
</script>

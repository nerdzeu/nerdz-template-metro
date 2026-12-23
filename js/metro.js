/*
 * NERDZ Metro - template behaviour that the shared JS (default.js & co.) does not cover:
 * appearance (theme, accent colour, fixed navigation bar, compact mode), the user menu of the
 * navigation bar, browser notifications, counter badges, login form, tabs and PM bubbles.
 *
 * This file is loaded in <head>, before the core's jclass.js: N exists only once the DOM is ready.
 */
(function() {
    "use strict";

    /* ---- appearance: applied to <html> as early as possible, to avoid a flash ---- */
    var THEMES = ["dark", "light", "black", "pure"];
    var ACCENTS = {
        cyan: "#1ba1e2", cobalt: "#0050ef", teal: "#00aba9", emerald: "#008a00", lime: "#a4c400", amber: "#f0a30a",
        orange: "#fa6800", red: "#e51400", magenta: "#d80073", violet: "#a0f", steel: "#647687"
    };
    var DEFAULTS = { theme: "dark", accent: "cyan", header: "static", compact: "0" };
    // the attribute of <html> that each setting drives, and the value that means "no attribute"
    var ATTRS = { theme: ["data-theme", "dark"], accent: ["data-accent", "cyan"], header: ["data-header", "static"], compact: ["data-density", "0"] };
    var STORE_KEY = "metro-appearance"; // a local copy, so that the page starts with it
    var appearance = $.extend({}, DEFAULTS);

    function valid(key, value) {
        switch (key) {
        case "theme": return THEMES.indexOf(value) !== -1;
        case "accent": return Object.prototype.hasOwnProperty.call(ACCENTS, value);
        case "header": return value === "fixed" || value === "static";
        case "compact": return value === "1" || value === "0";
        }
        return false;
    }

    // Apply a setting to the page (not stored): an invalid value falls back to the default.
    function set(key, value) {
        value = String(value);
        if (!valid(key, value)) {
            value = DEFAULTS[key];
        }
        appearance[key] = value;
        var attr = ATTRS[key];
        if (value === attr[1]) {
            document.documentElement.removeAttribute(attr[0]);
        } else {
            document.documentElement.setAttribute(attr[0], key === "compact" ? "compact" : value);
        }
        return value;
    }

    function storeLocal() {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(appearance));
        } catch (ignore) {
            // storage can be disabled: the choice simply won't persist locally
        }
    }

    function load() {
        var saved = null;
        try {
            saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
            // the settings of the old Metro (2014) in this browser: kept, once
            var old = JSON.parse(localStorage.getItem("metro-options") || "null");
            if (!saved && old && typeof old === "object") {
                saved = { theme: old.theme, accent: old.color === "default" ? "cyan" : old.color, header: old.fixedHeader ? "fixed" : "static" };
            }
            localStorage.removeItem("metro-options");
        } catch (ignore) {
            saved = null;
        }
        $.each(DEFAULTS, function(key) {
            set(key, saved && saved[key] !== undefined ? saved[key] : DEFAULTS[key]);
        });
        if (saved) {
            storeLocal();
        }
    }
    load();

    /* ---- browser notifications: on when the browser allows them, unless turned off here ---- */
    var NOTIFY_KEY = "metro-desktop-notify"; // "1" on, "0" off or "not now", unset: never asked

    function desktopNotifySupported() {
        // Chrome on Android shows notifications only from a service worker: there, only push
        return "Notification" in window && (!/Android/i.test(navigator.userAgent) || pushSupported());
    }

    /* ---- push: the notifications arrive with every NERDZ tab closed too ---- */
    // The service worker /push-sw.php shows them, unless a NERDZ tab has the focus; while the
    // browser is subscribed, the tabs show none of their own (watchCounters).
    var pushActive = false;

    function pushSupported() {
        return "serviceWorker" in navigator && "PushManager" in window && window.isSecureContext;
    }

    function pushRequest(action, data) {
        return $.ajax({ type: "POST", url: "/pages/profile/push.json.php?action=" + action, data: data || {}, dataType: "json" });
    }

    function base64UrlBytes(s) {
        var raw = atob((s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
        var out = new window.Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) {
            out[i] = raw.charCodeAt(i);
        }
        return out;
    }

    function sameKey(a, b) {
        if (!a || a.byteLength !== b.byteLength) {
            return false;
        }
        a = new window.Uint8Array(a);
        for (var i = 0; i < b.length; i++) {
            if (a[i] !== b[i]) {
                return false;
            }
        }
        return true;
    }

    // Subscribe this browser (on) or forget its subscription (off). On every page: the
    // subscription is registered for the user of the session, at no cost when it already is.
    function syncPush(on) {
        if (!pushSupported()) {
            return;
        }
        if (!on) {
            pushActive = false;
            navigator.serviceWorker.getRegistration("/").then(function(reg) {
                return reg && reg.pushManager.getSubscription();
            }).then(function(sub) {
                if (sub) {
                    pushRequest("del", { endpoint: sub.endpoint });
                    return sub.unsubscribe();
                }
            }).catch(function() {});
            return;
        }
        pushRequest("key").done(function(d) {
            if (!d || d.status !== "ok" || !d.message) {
                return; // push is off on this server: the tabs notify
            }
            var key = base64UrlBytes(d.message);
            navigator.serviceWorker.register("/push-sw.php", { scope: "/" }).then(function() {
                return navigator.serviceWorker.ready;
            }).then(function(reg) {
                return reg.pushManager.getSubscription().then(function(sub) {
                    // a subscription made with another key no longer works
                    if (sub && !sameKey(sub.options && sub.options.applicationServerKey, key)) {
                        return sub.unsubscribe().then(function() { return null; });
                    }
                    return sub;
                }).then(function(sub) {
                    return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
                });
            }).then(function(sub) {
                var json = sub.toJSON();
                pushRequest("add", { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth }).done(function(r) {
                    pushActive = !!(r && r.status === "ok");
                });
            }).catch(function() {
                // refused or unsupported: the tabs notify
            });
        });
    }

    function desktopNotifyChoice() {
        try {
            return localStorage.getItem(NOTIFY_KEY);
        } catch (ignore) {
            return null;
        }
    }

    function desktopNotifyOn() {
        return desktopNotifySupported() && Notification.permission === "granted" && desktopNotifyChoice() !== "0";
    }

    // Ask the browser (only from a click: Firefox and Safari refuse otherwise) and remember the outcome.
    function requestDesktopNotify(then) {
        var done = function(permission) {
            setDesktopNotify(permission === "granted");
            then(permission);
        };
        // older Safari only takes a callback, the others return a promise
        var asked = false, once = function(permission) {
            if (!asked) {
                asked = true;
                done(permission);
            }
        };
        var p = Notification.requestPermission(once);
        if (p && typeof p.then === "function") {
            p.then(once);
        }
    }

    // Invite to turn them on, once: a small box at the bottom, after the cookie notice is gone.
    function inviteDesktopNotify() {
        var $header = $("#site_title");
        if (!desktopNotifySupported() || Notification.permission !== "default" || desktopNotifyChoice() !== null ||
            !$header.data("notify-ask") || $("#cookieChoiceInfo").length) {
            return;
        }
        var $box = $("<div>", { id: "notify-invite", role: "region", "aria-label": $header.data("notify-ask") })
            .append($("<p>").text($header.data("notify-ask")))
            .append($("<div>", { "class": "notify-invite-actions" })
                .append($("<button>", { type: "button", "class": "btn btn-primary notify-invite-yes" }).text($header.data("notify-enable")))
                .append($("<button>", { type: "button", "class": "btn notify-invite-no" }).text($header.data("notify-later"))));
        $box.on("click", ".notify-invite-yes", function() {
            $box.remove();
            requestDesktopNotify(function() {});
        }).on("click", ".notify-invite-no", function() {
            $box.remove();
            setDesktopNotify(false);
        });
        $("body").append($box);
    }

    function setDesktopNotify(on) {
        try {
            localStorage.setItem(NOTIFY_KEY, on ? "1" : "0");
        } catch (ignore) {
            // storage disabled: the choice can't be remembered
        }
        syncPush(on);
    }

    // Settings > Themes: the checkbox asks for the permission (it needs a user gesture).
    function initDesktopNotifyToggle() {
        var $box = $("#metro-desktop-notify"), $res = $("#metro-desktop-notify-res");
        var say = function(key) {
            $res.text(key ? $res.data(key) : "").prop("hidden", !key);
        };
        if (!desktopNotifySupported()) {
            $box.prop("disabled", true);
            say("unsupported");
            return;
        }
        $box.prop("checked", desktopNotifyOn());
        say(Notification.permission === "denied" ? "denied" : null);
        $box.off("change.metro").on("change.metro", function() {
            if (!this.checked) {
                setDesktopNotify(false);
                say(null);
                return;
            }
            requestDesktopNotify(function(permission) {
                $box.prop("checked", permission === "granted");
                say(permission === "denied" ? "denied" : null);
            });
        });
    }

    // Show a system notification when a counter grows while the user is elsewhere.
    function watchCounters() {
        // the core triggers nerdz:<kind> also for the first poll (0 -> current count):
        // only the changes after it are new
        var ready = { notification: false, pm: false };
        $(document).ajaxComplete(function(e, xhr, settings) {
            if (/\/pages\/pm\/notify\.json\.php/.test(settings.url)) {
                ready.pm = true;
            } else if (/\/pages\/profile\/notify\.json\.php/.test(settings.url)) {
                ready.notification = true;
            }
        });
        $(document).on("nerdz:notification.metro nerdz:pm.metro", function(e, counter, prev) {
            var kind = e.type === "nerdz:pm" ? "pm" : "notification";
            if (counter < prev) {
                try {
                    localStorage.removeItem("metro-notified-" + kind);
                } catch (ignore) {
                    // no storage: nothing to forget
                }
            }
            // "away": another tab, or another window in front of this one
            var away = document.hidden || !document.hasFocus();
            // with push, the service worker notifies
            if (!ready[kind] || !(counter > prev) || !away || !desktopNotifyOn() || pushActive) {
                return;
            }
            // several open tabs see the same new count: the first one to see it notifies
            var shownKey = "metro-notified-" + kind;
            try {
                if (localStorage.getItem(shownKey) === String(counter)) {
                    return;
                }
                localStorage.setItem(shownKey, String(counter));
            } catch (ignore) {
                // no storage: each tab notifies
            }
            var fresh = counter - prev;
            var summary = function() {
                showDesktopNotify(kind, {
                    title: "NERDZ",
                    body: String($("#site_title").data(kind === "pm" ? "pm-text" : "notify-text") || "").replace("%d", counter),
                    tag: kind
                });
            };
            if (fresh > PREVIEW_MAX) {
                // too many to show one by one: the count says more
                summary();
                return;
            }
            // what is new, with the preview of the message, like the push notifications of the app
            $.ajax({
                type: "POST",
                url: "/pages/profile/notifyLatest.json.php",
                data: { kind: kind, limit: fresh },
                dataType: "json"
            }).done(function(d) {
                var items = d && d.status === "ok" && $.isArray(d.message) ? d.message : [];
                if (!items.length) {
                    summary();
                    return;
                }
                // the oldest first: the newest ends on top
                $.each(items.slice(0, fresh).reverse(), function(i, item) {
                    showDesktopNotify(kind, item);
                });
            }).fail(summary);
        });
    }

    // the most notifications shown one by one for a single change of a counter
    var PREVIEW_MAX = 3;

    // item: title, body, tag and, for one notification, the page to open (url) and what to mark
    // read when it is opened (read). Without url a click opens the list (or the inbox).
    function showDesktopNotify(kind, item) {
        try {
            // the tag collapses the notifications of several open tabs into one, and a newer
            // notification about the same post replaces the older; without renotify, Chrome
            // replaces one still in the tray silently, with no popup
            var n = new Notification(item.title || "NERDZ", {
                body: item.body || "",
                tag: "nerdz-" + kind + "-" + (item.tag || ""),
                renotify: true,
                icon: $("link[rel=image_src]").attr("href")
            });
            n.onclick = function() {
                window.focus();
                n.close();
                if (item.url) {
                    openDesktopNotify(item);
                } else if (kind === "pm") {
                    window.location.href = "/pm.php";
                } else {
                    // a fresh list: the bell toggles it
                    $("#notify_list").remove();
                    $("#notifycounter").trigger("click");
                }
            };
        } catch (ignore) {
            // the browser refused to show it: nothing else to do
        }
    }

    // open the page of a notification, read first, as a click in the list does
    function openDesktopNotify(item) {
        var done = false, go = function() {
            if (!done) {
                done = true;
                if (item.url === window.location.pathname + window.location.hash) {
                    window.location.reload();
                } else {
                    window.location.href = item.url;
                }
            }
        };
        if (!item.read || !N.json || !N.json.markNotificationRead) {
            go();
            return;
        }
        N.json.markNotificationRead(item.read, go);
        // a slow answer must not hold the user back
        setTimeout(go, 1500);
    }

    // The server stores the template's variables as a whole: change one, keep the others.
    function withTplVars(changes) {
        return $.extend({}, typeof N.tplVars === "object" && N.tplVars ? N.tplVars : {}, changes);
    }

    // Apply, remember locally and, for a logged-in user, store on the server (Settings > Themes
    // shows the outcome in $res, when given).
    function choose(key, value, $res) {
        value = set(key, value);
        storeLocal();
        syncPickers();
        if (typeof N === "undefined" || !N.isLoggedIn()) {
            return value;
        }
        var change = {};
        change[key] = value;
        if ($res && $res.length) {
            $res.prop("hidden", false).text("…");
        }
        // N.tplVars follows at once: a second choice made before the answer to the first
        // must not send the old value of the first again
        var vars = withTplVars(change);
        N.tplVars = vars;
        N.json.setTemplateVars({ vars: vars, tok: $("#site_title").data("tok") }, function(d) {
            if ($res && $res.length) {
                $res.html(d && d.message ? d.message : "");
            }
        });
        return value;
    }

    /* ---- tile pickers: <div class="tile-picker" data-pick="theme|accent" data-label-*="…"> ---- */
    function renderPickers(root) {
        $(root || document).find(".tile-picker:not([data-ready])").each(function() {
            var $p = $(this), key = $p.data("pick"), values = key === "theme" ? THEMES : $.map(ACCENTS, function(v, k) {
                return k;
            });
            $p.attr("data-ready", "1");
            $.each(values, function(i, value) {
                // the names of the themes come from the language files, the accents keep their Metro names
                var name = String($p.data("label-" + value) || value);
                $("<button>", { type: "button", "class": "tile tile-" + key, "data-value": value, title: name, "aria-label": name })
                    .attr("data-" + key, value)
                    .appendTo($p);
            });
        });
        syncPickers();
    }

    function syncPickers() {
        $(".tile-picker").each(function() {
            var $p = $(this), current = appearance[$p.data("pick")];
            $p.children(".tile").each(function() {
                var on = $(this).data("value") === current;
                $(this).toggleClass("selected", on).attr("aria-pressed", on ? "true" : "false");
            });
        });
        $("#metro-fixed-header").prop("checked", appearance.header === "fixed");
        $("#metro-compact").prop("checked", appearance.compact === "1");
    }

    window.NerdzMetro = {
        themes: THEMES,
        accents: ACCENTS,
        get: function(key) {
            return appearance[key];
        },
        choose: choose,
        renderPickers: renderPickers,
        initDesktopNotifyToggle: initDesktopNotifyToggle
    };

    $(function() {
        var $html = $(document.documentElement),
            $body = $(document.body),
            $header = $("#site_title");

        // The server-side values (Settings > Themes) win over the local copy.
        var vars = typeof N !== "undefined" && N.tplVars ? N.tplVars : null;
        if (vars) {
            $.each(DEFAULTS, function(key) {
                if (vars[key] !== undefined) {
                    set(key, vars[key]);
                }
            });
            storeLocal();
        }
        renderPickers();

        $(document).on("click", ".tile-picker .tile", function() {
            var $p = $(this).closest(".tile-picker");
            choose($p.data("pick"), $(this).data("value"), $($p.data("res")));
        });
        $(document).on("change", "#metro-fixed-header", function() {
            choose("header", this.checked ? "fixed" : "static", $("#metro-fixed-header-res"));
        });
        $(document).on("change", "#metro-compact", function() {
            choose("compact", this.checked ? "1" : "0", $("#metro-compact-res"));
        });

        /* ---- the user menu of the navigation bar ---- */
        var $userToggle = $(".usermenu-toggle"), $userMenu = $("#usermenu");

        function setUserMenu(open) {
            $userMenu.prop("hidden", !open);
            $userToggle.attr("aria-expanded", open ? "true" : "false");
        }

        $userToggle.on("click", function(e) {
            e.stopPropagation();
            setUserMenu($userMenu.prop("hidden"));
        });
        $(document).on("click", function(e) {
            if (!$userMenu.prop("hidden") && !$(e.target).closest("#usermenu").length) {
                setUserMenu(false);
            }
        });

        /* ---- mobile toggles ---- */
        var $drawer = $("#left_col.drawer");
        var $menuToggle = $(".menu-toggle");
        if (!$drawer.length) {
            $menuToggle.remove();
        }

        function setOpen($btn, $target, cls, open) {
            $target.toggleClass(cls, open);
            $btn.attr("aria-expanded", open ? "true" : "false");
        }

        function closeDrawer() {
            setOpen($menuToggle, $body, "drawer-open", false);
        }

        $menuToggle.on("click", function(e) {
            e.stopPropagation();
            setOpen($menuToggle, $body, "drawer-open", !$body.hasClass("drawer-open"));
        });

        // tap outside the drawer, or follow a link inside it, closes it
        $(document).on("click", function(e) {
            if ($body.hasClass("drawer-open") && !$(e.target).closest("#left_col").length) {
                closeDrawer();
            }
        });
        $drawer.on("click", "a[href]:not([href='#'])", closeDrawer);
        $drawer.on("click", ".selectlang, .projlang, #profilePostList, #projectPostList", closeDrawer);

        $(".search-toggle").on("click", function() {
            var open = !$header.hasClass("search-open");
            setOpen($(this), $header, "search-open", open);
            if (open) {
                $header.find(".topbar-search input").trigger("focus");
            }
        });

        $(".login-toggle").on("click", function() {
            var open = !$header.hasClass("login-panel-open");
            setOpen($(this), $header, "login-panel-open", open);
            if (open) {
                $("#loginfrm input[name=username]").trigger("focus");
            }
        });

        $(document).on("keydown", function(e) {
            if (e.key === "Escape") {
                closeDrawer();
                setUserMenu(false);
                $header.removeClass("search-open login-panel-open");
                $("#notify_list").remove();
            }
        });

        /* ---- counters: hide the badge when there is nothing new ---- */
        $("#pmcounter, #notifycounter").each(function() {
            var el = this;
            var sync = function() {
                var n = parseInt($.trim(el.textContent), 10);
                el.setAttribute("data-count", isNaN(n) ? "0" : String(n));
            };
            sync();
            new MutationObserver(sync).observe(el, { childList: true, characterData: true, subtree: true });
        });

        // the bell icon opens the notification list too (default.js listens on #notifycounter)
        $(".notifybtn").on("click", function(e) {
            if (!$(e.target).closest("#notifycounter").length) {
                $("#notifycounter").trigger("click");
            }
        });

        // close the notification list when clicking elsewhere
        $(document).on("click", function(e) {
            if ($("#notify_list").length && !$(e.target).closest("#notify_list, .notifybtn").length) {
                $("#notify_list").remove();
            }
        });

        /* ---- login (delegated: the form is re-rendered on errors) ---- */
        $(document).on("submit", "#loginfrm", function(event) {
            event.preventDefault();
            var $form = $(this), t = $("#title_right"), tmp = t.html();
            N.json.login($form.serialize() + "&query_string=" + encodeURIComponent($form.data("querystring") || ""), function(r) {
                if (r.status === "ok") {
                    t.html($("<h2>").html(r.message)); // lang strings come escaped, with <br /> for new lines
                    setTimeout(function() {
                        if (typeof r.redirect === "undefined") {
                            document.location.reload();
                        } else {
                            document.location.href = r.redirect + window.location.search;
                        }
                    }, 1500);
                } else {
                    t.html($("<h2 class='error'>").html(r.message));
                    setTimeout(function() {
                        t.html(tmp);
                    }, 1500);
                }
            });
        });

        /* ---- profile/project: "about" toggle on small screens ---- */
        $(".extra-toggle").on("click", function() {
            var $main = $("#main");
            $main.toggleClass("show-extra");
            $(this).attr("aria-expanded", $main.hasClass("show-extra") ? "true" : "false");
        });

        /* ---- tab bars: highlight the selected tab ---- */
        $(".tabs").on("click", "> [id]", function() {
            $(this).addClass("active").siblings().removeClass("active");
        });

        /* ---- PM: align my own messages to the right ---- */
        var me = $header.data("me");
        if (me) {
            var markMine = function(root) {
                $(root).find("div[id^='pm']").each(function() {
                    var from = $.trim($(this).find(".nerdz_from a").first().text());
                    $(this).toggleClass("mine", from === String(me));
                });
            };
            var content = document.getElementById("content");
            if (content) {
                new MutationObserver(function() {
                    markMine(content);
                }).observe(content, { childList: true, subtree: true });
            }
        }

        if (typeof N !== "undefined" && N.isLoggedIn()) {
            watchCounters();
            inviteDesktopNotify();
            if (desktopNotifyOn()) {
                syncPush(true);
            }
            // the invitation waits for the cookie notice to be dismissed
            $(document).on("click", "#cookieChoiceDismiss", function() {
                setTimeout(inviteDesktopNotify, 0);
            });
        }

        $html.addClass("js");
    });
}());

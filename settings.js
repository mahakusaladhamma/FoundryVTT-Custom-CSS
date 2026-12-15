import { CcssEditor } from "./ccss-editor.js";

const mod = "custom-css";
const DEFAULT_CSS = "/* Custom CSS */";

export class Settings {
    static createStylesheet(scope, css = DEFAULT_CSS, name = null) {
        return { id: foundry.utils.randomID(), name: name ?? game.i18n.localize("CCSS.stylesheet.untitled"), scope, enabled: true, css };
    }

    static _normalize(files, scope) {
        if (!Array.isArray(files)) return [];
        return files.filter(file => file && typeof file === "object").map((file, index) => ({
            id: String(file.id || foundry.utils.randomID()),
            name: String(file.name || `${game.i18n.localize("CCSS.stylesheet.untitled")} ${index + 1}`),
            scope,
            enabled: file.enabled !== false,
            css: String(file.css ?? "")
        }));
    }

    static getStylesheets(scope) {
        const key = scope === "world" ? "worldStylesheets" : "userStylesheets";
        const stored = this._normalize(game.settings.get(mod, key), scope);
        if (stored.length) return stored;
        let legacy = game.settings.get(mod, scope === "world" ? "worldStylesheet" : "userStylesheet");
        if (scope === "world" && (!legacy || legacy === DEFAULT_CSS)) legacy = game.settings.get(mod, "stylesheet");
        if (!legacy || legacy === DEFAULT_CSS) return [];
        return [this.createStylesheet(scope, legacy, game.i18n.localize(scope === "world" ? "CCSS.stylesheet.migratedWorld" : "CCSS.stylesheet.migratedUser"))];
    }

    static getAllStylesheets() {
        return [...this.getStylesheets("world"), ...this.getStylesheets("user")];
    }

    static getCombinedCss() {
        if (this.disableAll) return "";
        return this.getAllStylesheets().filter(file => file.enabled).map(file => {
            const safeName = file.name.replaceAll("*/", "* /");
            return `/* --- ${safeName} --- */\n${file.css}`;
        }).join("\n\n");
    }

    static async updateStylesheets(files) {
        const world = this._normalize(files.filter(file => file.scope === "world"), "world");
        const user = this._normalize(files.filter(file => file.scope === "user"), "user");
        if (game.user.isGM) {
            await game.settings.set(mod, "worldStylesheets", world);
            await game.settings.set(mod, "stylesheet", DEFAULT_CSS);
            await game.settings.set(mod, "worldStylesheet", DEFAULT_CSS);
        }
        await game.settings.set(mod, "userStylesheets", user);
        await game.settings.set(mod, "userStylesheet", DEFAULT_CSS);
        await window.CustomCss.applyStyles();
        if (game.user.isGM) game.socket.emit("module.custom-css");
    }

    static get doTransition() { return game.settings.get(mod, "transition"); }

    static get disableAll() { return game.settings.get(mod, "disableAll"); }

    static registerSettings() {
        for (const [key, scope, type, value] of [
            ["stylesheet", "world", String, DEFAULT_CSS], ["worldStylesheet", "world", String, DEFAULT_CSS],
            ["userStylesheet", "client", String, DEFAULT_CSS], ["worldStylesheets", "world", Object, []],
            ["userStylesheets", "client", Object, []]
        ]) game.settings.register(mod, key, { scope, config: false, type, default: value });
        game.settings.registerMenu(mod, "settingsMenu", {
            name: game.i18n.localize("CCSS.settings.settingsMenu.name"), label: game.i18n.localize("CCSS.settings.settingsMenu.label"),
            icon: "fas fa-wrench", type: CcssEditor, restricted: false
        });
        game.settings.register(mod, "transition", {
            name: game.i18n.localize("CCSS.settings.transition.name"), hint: game.i18n.localize("CCSS.settings.transition.hint"),
            scope: "client", config: true, type: Boolean, default: true
        });
        game.settings.register(mod, "disableAll", {
            name: game.i18n.localize("CCSS.settings.disableAll.name"),
            hint: game.i18n.localize("CCSS.settings.disableAll.hint"),
            scope: "client",
            config: true,
            type: Boolean,
            default: false,
            onChange: () => window.CustomCss?.applyStyles(false)
        });
    }
}

import { Settings } from "./settings.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** An ordered stylesheet manager for world and client-local CSS. */
export class CcssEditor extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: "ccss-settings-form",
        classes: ["sheet", "ccss-editor"],
        tag: "form",
        position: { width: 760, height: 720 },
        window: { resizable: true, title: "CCSS.settings.settingsMenu.title", contentClasses: ["standard-form", "ccss-stylesheet-container"] },
        form: { handler: CcssEditor.ccssFormHandler, submitOnChange: false, closeOnSubmit: false }
    };

    static PARTS = {
        stylesheet: { template: "modules/custom-css/templates/settings.hbs" },
        footer: { template: "templates/generic/form-footer.hbs" }
    };

    _dirty = false;
    _selectedId = null;
    _files = [];
    _initialized = false;

    _configureRenderOptions(options) {
        super._configureRenderOptions(options);
        options.parts = ["stylesheet", "footer"];
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        if (!this._initialized) {
            this._files = Settings.getAllStylesheets();
            this._selectedId = this._files[0]?.id ?? null;
            this._initialized = true;
        }
        return context;
    }

    async _preparePartContext(partId, context) {
        context.partId = `${this.id}-${partId}`;
        context.isGM = game.user.isGM;
        context.files = this._files.map((file, index) => ({ ...file, index: index + 1, selected: file.id === this._selectedId, canEdit: file.scope === "user" || game.user.isGM }));
        context.selected = this._files.find(file => file.id === this._selectedId) ?? null;
        context.canEditSelected = context.selected?.scope === "user" || game.user.isGM;
        context.buttons = [
            { type: "submit", icon: "fas fa-check", label: "CCSS.settings.apply", name: "ccss-apply" },
            { type: "submit", icon: "fas fa-save", label: "CCSS.settings.save", name: "ccss-save" }
        ];
        return context;
    }

    static async ccssFormHandler(event) {
        this._captureEditor();
        await Settings.updateStylesheets(this._files);
        this._dirty = false;
        if (event.submitter?.name === "ccss-save") await this.close();
    }

    _captureEditor() {
        const file = this._files.find(entry => entry.id === this._selectedId);
        if (!file) return;
        const editor = this.element?.querySelector("#ccss-file-content");
        const name = this.element?.querySelector("#ccss-file-name");
        if (editor) file.css = editor.value ?? editor.textContent ?? "";
        if (name) file.name = name.value.trim() || game.i18n.localize("CCSS.stylesheet.untitled");
    }

    async _refresh(selectedId = this._selectedId) {
        this._selectedId = selectedId;
        await this.render({ parts: ["stylesheet"] });
    }

    _onRender(context, options) {
        super._onRender(context, options);
        const root = this.element;
        if (!root) return;
        root.querySelectorAll("[data-file-id]").forEach(button => button.addEventListener("click", async event => {
            event.preventDefault();
            this._captureEditor();
            await this._refresh(event.currentTarget.dataset.fileId);
        }));
        root.querySelectorAll("[data-action='add']").forEach(button => button.addEventListener("click", async event => {
            event.preventDefault();
            this._captureEditor();
            const file = Settings.createStylesheet(event.currentTarget.dataset.scope);
            const lastScopeIndex = this._files.findLastIndex(entry => entry.scope === file.scope);
            const insertionIndex = lastScopeIndex >= 0 ? lastScopeIndex + 1 : (file.scope === "world" ? 0 : this._files.length);
            this._files.splice(insertionIndex, 0, file);
            this._dirty = true;
            await this._refresh(file.id);
        }));
        root.querySelectorAll("[data-action='toggle']").forEach(button => button.addEventListener("click", async event => {
            event.preventDefault();
            event.stopPropagation();
            this._captureEditor();
            const file = this._files.find(entry => entry.id === event.currentTarget.dataset.id);
            if (!file || (file.scope === "world" && !game.user.isGM)) return;
            file.enabled = !file.enabled;
            this._dirty = true;
            await this._refresh(file.id);
        }));
        root.querySelectorAll("[data-action='move']").forEach(button => button.addEventListener("click", async event => {
            event.preventDefault();
            event.stopPropagation();
            this._captureEditor();
            const id = event.currentTarget.dataset.id;
            const direction = Number(event.currentTarget.dataset.direction);
            const index = this._files.findIndex(entry => entry.id === id);
            const target = index + direction;
            if (index < 0 || target < 0 || target >= this._files.length || this._files[index].scope !== this._files[target].scope) return;
            [this._files[index], this._files[target]] = [this._files[target], this._files[index]];
            this._dirty = true;
            await this._refresh(id);
        }));
        root.querySelector("[data-action='delete']")?.addEventListener("click", async event => {
            event.preventDefault();
            this._captureEditor();
            const file = this._files.find(entry => entry.id === this._selectedId);
            if (!file || (file.scope === "world" && !game.user.isGM)) return;
            const confirmed = await foundry.applications.api.DialogV2.confirm({
                window: { title: game.i18n.localize("CCSS.stylesheet.deleteTitle") },
                content: `<p>${game.i18n.format("CCSS.stylesheet.deleteConfirm", { name: foundry.utils.escapeHTML(file.name) })}</p>`
            });
            if (!confirmed) return;
            const index = this._files.indexOf(file);
            this._files.splice(index, 1);
            this._dirty = true;
            await this._refresh(this._files[Math.min(index, this._files.length - 1)]?.id ?? null);
        });
        root.addEventListener("input", () => { this._dirty = true; });
        root.addEventListener("change", () => { this._dirty = true; });
    }
}

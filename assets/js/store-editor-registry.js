/* Anaxx Store Management — template-aware editor registry.
 *
 * Shared product form and persistence remain in admin.js. This registry
 * resolves the store's real template marker and supplies the correct
 * template-specific editor adapter and variation suggestions.
 *
 * Add new template adapters here only when their template and persistence
 * contract are implemented. Unknown stores retain the legacy variant editor
 * behaviour until they are explicitly migrated.
 */
(function (root) {
  "use strict";

  var DEFINITIONS = [
    {
      id: "wig-growth",
      label: "Wig Growth",
      markers: ["wig", "wigs", "wig-master", "wigmaster"],
      profileId: "wig",
      description: "Hair-specific product options such as length, texture, lace type and density.",
      mark: "W"
    },
    {
      id: "wig-starter",
      label: "Wig Starter",
      markers: ["wig-starter", "wigstarter"],
      profileId: "wig-starter",
      description: "A focused hair catalogue with the relevant wig and hair options.",
      mark: "W"
    },
    {
      id: "skin-growth",
      label: "Skin Growth",
      markers: ["skin-growth", "skingrowth"],
      profileId: "skin-growth",
      description: "Beauty product options such as shade, size and scent.",
      mark: "B"
    },
    {
      id: "skin-starter",
      label: "Skin Starter",
      markers: ["skin-starter", "skinstarter"],
      profileId: "skin-starter",
      description: "A focused skincare and beauty catalogue.",
      mark: "B"
    },
    {
      id: "gadget-growth",
      label: "Gadget Commerce Growth",
      markers: ["gadget-growth", "gadgetgrowth", "gadget"],
      profileId: "gadget-growth",
      description: "Electronics fields, technical specifications and category-aware device options.",
      mark: "G"
    }
  ];

  function normalise(value) {
    return String(value == null ? "" : value).trim().toLowerCase();
  }

  function compact(value) {
    return normalise(value).replace(/[\\s_-]+/g, "");
  }

  function readTheme(raw) {
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
    if (typeof raw !== "string" || !raw.trim()) return {};
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function resolve(store) {
    var theme = readTheme(store && store.theme);
    var values = ["template", "vertical", "design", "preset"].map(function (key) {
      return normalise(theme[key]);
    }).filter(Boolean);

    for (var i = 0; i < DEFINITIONS.length; i++) {
      var definition = DEFINITIONS[i];
      var markers = definition.markers || [];
      for (var j = 0; j < values.length; j++) {
        for (var k = 0; k < markers.length; k++) {
          if (values[j] === markers[k] || compact(values[j]) === compact(markers[k])) {
            return Object.assign({ known: true }, definition);
          }
        }
      }
    }
    return {
      id: "legacy",
      label: "General product editor",
      profileId: "generic",
      description: "Standard product information and selectable options.",
      mark: "A",
      known: false
    };
  }

  function profileFor(store) {
    var definition = resolve(store);
    var schemas = root.AnaxxCatalogueSchemas;
    if (!schemas || typeof schemas.resolve !== "function") return null;
    return schemas.resolve(definition.profileId);
  }

  function variationPresets(store, category) {
    var definition = resolve(store);
    if (!definition.known) return undefined;

    if (definition.id === "gadget-growth") {
      var gadget = root.AnaxxProductGadget;
      return gadget && typeof gadget.presetsForCategory === "function"
        ? gadget.presetsForCategory(category)
        : {};
    }

    var profile = profileFor(store);
    return profile && profile.presets && typeof profile.presets === "object"
      ? profile.presets
      : {};
  }

  function mountProductEditor(store, hostId, product) {
    var definition = resolve(store);
    if (definition.id === "gadget-growth") {
      var gadget = root.AnaxxProductGadget;
      return gadget && typeof gadget.mount === "function" ? gadget.mount(hostId, product) : null;
    }
    return null;
  }

  function productFields(store) {
    var definition = resolve(store);
    if (definition.id === "gadget-growth" && root.AnaxxProductGadget) {
      return Array.isArray(root.AnaxxProductGadget.fields) ? root.AnaxxProductGadget.fields.slice() : [];
    }
    return [];
  }

  function contextMarkup(store) {
    var definition = resolve(store);
    if (!definition.known) return "";
    function esc(value) {
      return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }
    return '<section class="store-editor-context" aria-label="' + esc(definition.label) + ' product editor">' +
      '<span class="store-editor-context__mark" aria-hidden="true">' + esc(definition.mark) + '</span>' +
      '<div class="store-editor-context__copy">' +
        '<span class="store-editor-context__eyebrow">Template-specific product editor</span>' +
        '<strong>' + esc(definition.label) + '</strong>' +
        '<p>' + esc(definition.description) + '</p>' +
      '</div>' +
    '</section>';
  }

  root.AnaxxStoreEditorRegistry = {
    resolve: resolve,
    profileFor: profileFor,
    variationPresets: variationPresets,
    mountProductEditor: mountProductEditor,
    productFields: productFields,
    contextMarkup: contextMarkup,
    definitions: DEFINITIONS.slice()
  };
})(window);

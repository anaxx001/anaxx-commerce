/* Gadget Commerce product attributes (Growth template).
 *
 * Mounted by admin.js only for a store whose theme carries the Gadget marker.
 * Every field is owner-controlled; blank values stay blank and do not become
 * storefront claims.
 */
(function (root) {
  'use strict';

  var CONDITIONS = [
    { value: '', label: 'Not stated' },
    { value: 'new', label: 'New' },
    { value: 'refurbished', label: 'Refurbished' },
    { value: 'open_box', label: 'Open box' },
    { value: 'used', label: 'Used' }
  ];
  var VARIATION_PRESETS = {
    'Storage': ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'],
    'Memory / RAM': ['4 GB', '6 GB', '8 GB', '12 GB', '16 GB', '32 GB', '64 GB'],
    'Colour': ['Black', 'White', 'Silver', 'Blue', 'Gold', 'Other'],
    'Screen size': ['13 inch', '14 inch', '15.6 inch', '16 inch', '17 inch'],
    'Capacity': ['5,000 mAh', '10,000 mAh', '20,000 mAh', '30,000 mAh', 'Other'],
    'Connectivity': ['Wi-Fi', 'Bluetooth', 'USB-C', 'Lightning', '5G', '4G LTE'],
    'Cable length': ['0.5 m', '1 m', '1.5 m', '2 m', '3 m'],
    'Plug type': ['Type A', 'Type B', 'Type C', 'Type G', 'Type I'],
    'Strap size': ['18 mm', '20 mm', '22 mm', '24 mm', 'Other']
  };

  /* Suggested variation types are selected from the product's actual
     category. An empty or unrecognised category deliberately returns no
     suggestions; it must never fall back to the shared editor's wig presets. */
  var CATEGORY_VARIATION_KEYS = [
    { match: /(^|[^a-z])(?:smart ?phones?|phones?|mobile)([^a-z]|$)/, keys: ['Storage', 'Memory / RAM', 'Colour', 'Connectivity'] },
    { match: /tablet/, keys: ['Storage', 'Memory / RAM', 'Screen size', 'Colour', 'Connectivity'] },
    { match: /laptop|computer|desktop|pc/, keys: ['Storage', 'Memory / RAM', 'Screen size', 'Colour', 'Connectivity'] },
    { match: /smart ?watch|wearable/, keys: ['Strap size', 'Colour', 'Connectivity'] },
    { match: /audio|headphone|earbud|speaker/, keys: ['Colour', 'Connectivity', 'Cable length'] },
    { match: /camera|photography/, keys: ['Storage', 'Colour', 'Connectivity'] },
    { match: /gaming|console/, keys: ['Storage', 'Colour', 'Connectivity'] },
    { match: /tv|television|display|monitor/, keys: ['Screen size', 'Connectivity'] },
    { match: /network|router|modem/, keys: ['Connectivity'] },
    { match: /storage|drive|memory card/, keys: ['Capacity', 'Connectivity'] },
    { match: /power|charger|cable|accessor/, keys: ['Capacity', 'Connectivity', 'Cable length', 'Plug type', 'Colour'] }
  ];

  function presetsForCategory(category) {
    var name = String(category == null ? '' : category).trim().toLowerCase();
    if (!name) return {};
    var match = CATEGORY_VARIATION_KEYS.filter(function (entry) { return entry.match.test(name); })[0];
    if (!match) return {};
    var out = {};
    match.keys.forEach(function (key) {
      if (VARIATION_PRESETS[key]) out[key] = VARIATION_PRESETS[key].slice();
    });
    return out;
  }
  var SPEC_LABELS = [
    'Display', 'Processor', 'Memory', 'Storage', 'Graphics', 'Main camera',
    'Front camera', 'Battery', 'Battery life', 'Charging', 'Network',
    'Water resistance', 'Weight', 'Dimensions', 'Ports', 'Operating system',
    'Strap size', 'Case size', 'Connectivity', 'Noise cancelling'
  ];

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function storeIsGadget(store) {
    if (!store) return false;
    var theme = store.theme;
    if (typeof theme === 'string') {
      try { theme = JSON.parse(theme); } catch (e) { theme = {}; }
    }
    if (!theme || typeof theme !== 'object') return false;
    var marks = { gadget: 1, gadgetgrowth: 1 };
    var keys = ['template', 'vertical', 'design'];
    for (var i = 0; i < keys.length; i++) {
      var raw = theme[keys[i]];
      if (typeof raw !== 'string') continue;
      var value = raw.trim().toLowerCase();
      if (marks[value] || marks[value.replace(/[\s_-]+/g, '')]) return true;
    }
    return false;
  }

  function readList(value) {
    if (Array.isArray(value)) {
      return value.map(function (row) {
        if (typeof row === 'string') return row.trim();
        if (row && typeof row === 'object') return String(row.value || row.name || '').trim();
        return '';
      }).filter(Boolean);
    }
    if (typeof value === 'string') {
      return value.split(/[\n,;]+/).map(function (item) { return item.trim(); }).filter(Boolean);
    }
    return [];
  }

  function readSpecs(value) {
    if (!Array.isArray(value)) return [];
    return value.map(function (row) {
      if (Array.isArray(row)) return { label: String(row[0] || '').trim(), value: String(row[1] || '').trim() };
      if (row && typeof row === 'object') {
        return { label: String(row.label || row.name || '').trim(), value: String(row.value || '').trim() };
      }
      return { label: '', value: '' };
    }).filter(function (row) { return row.label && row.value; });
  }

  function specRow(spec, index) {
    return '<div class="two-col" data-spec="' + index + '" style="align-items:end">' +
      '<div class="field"><label>Specification</label><input data-spec-label list="axg-spec-labels" maxlength="40" value="' + esc(spec.label) + '" placeholder="Display"></div>' +
      '<div class="field"><label>Value</label><input data-spec-value maxlength="160" value="' + esc(spec.value) + '" placeholder="6.7&quot; AMOLED, 120 Hz"></div>' +
      '<div class="field"><label>&nbsp;</label><button type="button" class="btn btn-ghost btn-sm" data-remove-spec>Remove</button></div>' +
      '</div>';
  }

  function mount(id, product) {
    var host = document.getElementById(id);
    if (!host) return null;
    var p = product || {};
    var specs = readSpecs(p.specs);
    var fits = readList(p.compatible_models);

    function render() {
      host.innerHTML =
        '<div class="field"><label>Gadget attributes</label><p class="hint">Used by the Gadget Commerce storefront. Leave any field blank and no claim is shown.</p></div>' +
        '<div class="two-col">' +
        '<div class="field"><label for="axg-brand">Brand</label><input id="axg-brand" maxlength="60" value="' + esc(p.brand || '') + '" placeholder="Aurora"></div>' +
        '<div class="field"><label for="axg-model">Model</label><input id="axg-model" maxlength="80" value="' + esc(p.model || '') + '" placeholder="X6 Pro"></div>' +
        '</div>' +
        '<div class="two-col">' +
        '<div class="field"><label for="axg-sku">SKU (optional)</label><input id="axg-sku" maxlength="60" value="' + esc(p.sku || '') + '" placeholder="AUR-X6P-256"></div>' +
        '<div class="field"><label for="axg-condition">Condition</label><select id="axg-condition">' +
        CONDITIONS.map(function (condition) {
          return '<option value="' + esc(condition.value) + '"' +
            (String(p.condition || '') === condition.value ? ' selected' : '') + '>' + esc(condition.label) + '</option>';
        }).join('') +
        '</select></div></div>' +
        '<div class="two-col">' +
        '<div class="field"><label for="axg-warranty">Warranty (optional)</label><input id="axg-warranty" maxlength="240" value="' + esc(p.warranty_text || '') + '" placeholder="12 months manufacturer warranty"></div>' +
        '<div class="field"><label for="axg-auth">Authenticity (optional)</label><input id="axg-auth" maxlength="240" value="' + esc(p.authenticity_note || '') + '" placeholder="Sealed box with a verifiable serial number"></div>' +
        '</div>' +
        '<datalist id="axg-spec-labels">' + SPEC_LABELS.map(function (label) { return '<option value="' + esc(label) + '"></option>'; }).join('') + '</datalist>' +
        '<div class="field"><label>Specifications</label><p class="hint">Rows keep your order in the product and comparison tables.</p></div>' +
        '<div data-specs>' + specs.map(specRow).join('') + '</div>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-add-spec>Add specification</button>' +
        '<div class="field" style="margin-top:12px"><label for="axg-fits">Compatibility / compatible models</label>' +
        '<textarea id="axg-fits" rows="3" placeholder="Aurora X6 Pro, Vertex 9">' + esc(fits.join(', ')) + '</textarea>' +
        '<p class="hint">List compatible device or model names, one per line or comma separated. Leave blank when compatibility does not apply.</p></div>';

      function syncFromDom() {
        specs = Array.prototype.map.call(host.querySelectorAll('[data-spec]'), function (node) {
          return {
            label: node.querySelector('[data-spec-label]').value,
            value: node.querySelector('[data-spec-value]').value
          };
        });
      }
      host.querySelector('[data-add-spec]').onclick = function () {
        syncFromDom();
        specs.push({ label: '', value: '' });
        render();
      };
      host.querySelectorAll('[data-remove-spec]').forEach(function (button) {
        button.onclick = function () {
          syncFromDom();
          specs.splice(Number(button.closest('[data-spec]').dataset.spec), 1);
          render();
        };
      });
    }

    render();
    return {
      get: function () {
        function clean(value) {
          var text = String(value == null ? '' : value).trim();
          return text || null;
        }
        var rows = [];
        var seen = Object.create(null);
        host.querySelectorAll('[data-spec]').forEach(function (node) {
          var label = node.querySelector('[data-spec-label]').value.trim();
          var value = node.querySelector('[data-spec-value]').value.trim();
          if (!label || !value) return;
          var key = label.toLowerCase();
          if (seen[key]) throw new Error('Specification names must be unique ("' + label + '" appears twice).');
          seen[key] = true;
          rows.push({ label: label, value: value });
        });
        return {
          brand: clean(host.querySelector('#axg-brand').value),
          model: clean(host.querySelector('#axg-model').value),
          sku: clean(host.querySelector('#axg-sku').value),
          condition: clean(host.querySelector('#axg-condition').value),
          warranty_text: clean(host.querySelector('#axg-warranty').value),
          authenticity_note: clean(host.querySelector('#axg-auth').value),
          specs: rows,
          compatible_models: readList(host.querySelector('#axg-fits').value)
        };
      }
    };
  }

  root.AnaxxProductGadget = {
    mount: mount,
    storeIsGadget: storeIsGadget,
    presetsForCategory: presetsForCategory,
    fields: ['brand', 'model', 'sku', 'condition', 'warranty_text', 'authenticity_note', 'specs', 'compatible_models'],
    variationPresets: VARIATION_PRESETS
  };
})(window);

/*
 * The Amplify pages' stylesheets, in cascade order. Only AmplifyRoot imports this module, and
 * only lazy Amplify page chunks import the kit, so the Cloudscape pages never load these files.
 *
 * 1. amplify-layers.css declares the layers (base before components) and the scoped base rules.
 * 2. Amplify UI's per-component files, never styles.css, base.css or reset.css (global rules).
 * 3. amplify.css: the console's own rules and the kit's pieces, unlayered, under the wrapper.
 */
import './amplify-layers.css';
// Amplify UI's component files, in the order of its bundled styles.layer.css. Rules of equal
// specificity in one layer are decided by source order: .amplify-checkbox must follow .amplify-flex,
// or the flex default (align-items: stretch) stretches the checkbox into a tall pill.
import '@aws-amplify/ui-react/styles/_fieldControl.layer.css';
import '@aws-amplify/ui-react/styles/flex.layer.css';
import '@aws-amplify/ui-react/styles/grid.layer.css';
import '@aws-amplify/ui-react/styles/scrollView.layer.css';
import '@aws-amplify/ui-react/styles/text.layer.css';
import '@aws-amplify/ui-react/styles/badge.layer.css';
import '@aws-amplify/ui-react/styles/button.layer.css';
import '@aws-amplify/ui-react/styles/dropZone.layer.css';
import '@aws-amplify/ui-react/styles/fieldMessages.layer.css';
import '@aws-amplify/ui-react/styles/heading.layer.css';
import '@aws-amplify/ui-react/styles/icon.layer.css';
import '@aws-amplify/ui-react/styles/input.layer.css';
import '@aws-amplify/ui-react/styles/textArea.layer.css';
import '@aws-amplify/ui-react/styles/link.layer.css';
import '@aws-amplify/ui-react/styles/loader.layer.css';
import '@aws-amplify/ui-react/styles/placeholder.layer.css';
import '@aws-amplify/ui-react/styles/accordion.layer.css';
import '@aws-amplify/ui-react/styles/alert.layer.css';
import '@aws-amplify/ui-react/styles/autocomplete.layer.css';
import '@aws-amplify/ui-react/styles/breadcrumbs.layer.css';
import '@aws-amplify/ui-react/styles/card.layer.css';
import '@aws-amplify/ui-react/styles/collection.layer.css';
import '@aws-amplify/ui-react/styles/checkbox.layer.css';
import '@aws-amplify/ui-react/styles/checkboxField.layer.css';
import '@aws-amplify/ui-react/styles/divider.layer.css';
import '@aws-amplify/ui-react/styles/field.layer.css';
import '@aws-amplify/ui-react/styles/fieldGroup.layer.css';
import '@aws-amplify/ui-react/styles/fieldset.layer.css';
import '@aws-amplify/ui-react/styles/menu.layer.css';
import '@aws-amplify/ui-react/styles/message.layer.css';
import '@aws-amplify/ui-react/styles/pagination.layer.css';
import '@aws-amplify/ui-react/styles/passwordField.layer.css';
import '@aws-amplify/ui-react/styles/radio.layer.css';
import '@aws-amplify/ui-react/styles/radiogroup.layer.css';
import '@aws-amplify/ui-react/styles/radioGroupField.layer.css';
import '@aws-amplify/ui-react/styles/searchField.layer.css';
import '@aws-amplify/ui-react/styles/select.layer.css';
import '@aws-amplify/ui-react/styles/selectField.layer.css';
import '@aws-amplify/ui-react/styles/switchField.layer.css';
import '@aws-amplify/ui-react/styles/table.layer.css';
import '@aws-amplify/ui-react/styles/tabs.layer.css';
import '@aws-amplify/ui-react/styles/textAreaField.layer.css';
import '@aws-amplify/ui-react/styles/textField.layer.css';
import '@aws-amplify/ui-react/styles/toggleButton.layer.css';
import '@aws-amplify/ui-react/styles/toggleButtonGroup.layer.css';
import '@aws-amplify/ui-react/styles/fieldModifiers.layer.css';
import '@aws-amplify/ui-react/styles/visuallyHidden.layer.css';
import './amplify.css';

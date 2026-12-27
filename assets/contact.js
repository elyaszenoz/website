// Turns the contact form into an email in the visitor's own email app. Nothing is sent from the page.
(function () {
  var form = document.getElementById('contact-form');
  if (!form) return;
  var done = document.getElementById('contact-done');
  var copy = document.getElementById('contact-copy');
  form.hidden = false;
  function value(name) { return form.elements[name].value.trim(); }
  ['name', 'message'].forEach(function (name) {
    form.elements[name].addEventListener('input', function () { this.setCustomValidity(''); });
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    // "required" accepts plain spaces, so check the trimmed text as well.
    var blank = ['name', 'message'].filter(function (name) { return !value(name); })[0];
    if (blank) {
      form.elements[blank].setCustomValidity('Please fill in this field.');
      form.elements[blank].reportValidity();
      return;
    }
    var to = form.getAttribute('data-to');
    var company = value('company'), business = value('business');
    var lines = ['Name: ' + value('name')];
    if (company) lines.push('Company: ' + company);
    if (business) lines.push('Business: ' + business);
    lines.push('', value('message'));
    var text = lines.join('\n');
    var subject = 'Konstruktor: ' + (company || value('name'));
    copy.querySelector('button').setAttribute('data-copy', text);
    copy.hidden = false;
    done.textContent = 'Your email app should open now. Please send the email there. If nothing opens, copy the message and send it to ' + to + '.';
    window.location.href = 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text.replace(/\r?\n/g, '\r\n'));
  });
})();

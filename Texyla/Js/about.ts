/**
 * Content of the “About Texyla” dialog.
 */

export interface AboutStrings {
  version: string;
  tagline: string;
  docs: string;
  website: string;
}

export interface AboutDocLink {
  label: string;
  href: string;
}

export interface AboutOptions {
  strings: AboutStrings;
  version: string;
  logoUrl: string;
  docs: AboutDocLink[];
  website: string;
}

export function buildAboutContent(options: AboutOptions): HTMLElement {
  const root = document.createElement('div');
  root.className = 'texyla-about';

  const head = document.createElement('div');
  head.className = 'texyla-about__head';

  const logo = document.createElement('img');
  logo.className = 'texyla-about__logo';
  logo.src = options.logoUrl;
  logo.alt = '';
  head.appendChild(logo);

  const titles = document.createElement('div');

  const name = document.createElement('strong');
  name.className = 'texyla-about__name';
  name.textContent = 'Texyla';

  const version = document.createElement('span');
  version.className = 'texyla-about__version';
  version.textContent = `${options.strings.version} ${options.version}`;

  titles.appendChild(name);
  titles.appendChild(version);
  head.appendChild(titles);
  root.appendChild(head);

  const tagline = document.createElement('p');
  tagline.className = 'texyla-about__tagline';
  tagline.textContent = options.strings.tagline;
  root.appendChild(tagline);

  if (options.docs.length > 0) {
    const heading = document.createElement('h3');
    heading.className = 'texyla-about__heading';
    heading.textContent = options.strings.docs;
    root.appendChild(heading);

    const list = document.createElement('ul');
    list.className = 'texyla-about__links';

    for (const doc of options.docs) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = doc.href;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = doc.label;
      item.appendChild(link);
      list.appendChild(item);
    }

    root.appendChild(list);
  }

  const website = document.createElement('p');
  website.className = 'texyla-about__website';

  const websiteLink = document.createElement('a');
  websiteLink.href = options.website;
  websiteLink.target = '_blank';
  websiteLink.rel = 'noopener';
  websiteLink.textContent = options.website;

  website.textContent = `${options.strings.website}: `;
  website.appendChild(websiteLink);
  root.appendChild(website);

  return root;
}

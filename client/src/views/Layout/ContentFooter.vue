<template>
  <footer class="footer">
    <div class="container">
      <nav>
        <ul>
          <li>
            <a href="https://www.syncoop.org">Syncoop</a>
          </li>
          <li>
            <a href="/about">
              {{ $t('menu.about') }}
            </a>
          </li>
          <li>
            <a href="https://github.com/syncoop/syncoop">
              {{ $t('menu.sourcecode') }}
            </a>
          </li>
        </ul>
      </nav>
      <div class="copyright text-center">
        &copy; 2020
        <a href="https://www.syncoop.org" target="_blank">Syncoop</a>
      </div>
    </div>
  </footer>
</template>

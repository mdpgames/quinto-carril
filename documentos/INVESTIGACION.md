# Investigación de Quinto Carril

Lo más nuevo va arriba. [V] verificado, [M] citado de memoria, sin verificar.

## 22/12/2026 · Sensación de velocidad, roces y lugar de la sombra (pedido de Lutte)

**¿Por qué el centro de la pista parece más lento?**
- La velocidad propia se juzga sobre todo por la cantidad de bordes que pasan por segundo. Larish y Flach, 1990 [V, resumen] https://corescholar.libraries.wright.edu/psychology/367 → juntas, parches y huellas en los 5 carriles, donde antes había asfalto liso.
- Con menos contraste, el movimiento suele percibirse más lento. Thompson, 1982 [M]; repasado en Hassan, Thompson y Hammett, 2016 [V, resumen] https://pmc.ncbi.nlm.nih.gov/articles/PMC4915944 → las marcas son más visibles que el grano anterior, sin tapar autos ni monedas.
- Los autos del tránsito se acercan a cerca de la mitad de la velocidad del suelo; al seguirlos con la vista, todo parece más lento. **Observación propia.** → líneas de aire por toda la pista, más largas cuanto más rápido. "Menos movimiento" las apaga.

**¿Cuánto se puede rozar?**
- En juegos de esquivar, la zona de choque suele ser menor que el dibujo, y los casi choques son parte de la gracia. PC Gamer, *How hitboxes work* [V el texto, M la fecha] https://www.pcgamer.com/how-hitboxes-work → 10 px menos de cada costado, hasta 36 en las esquinas y 40 en lo que ya quedó atrás. De frente, solo 10. **Las medidas son decisión propia.**
- Medido con un piloto que toca tarde: 255 choques antes, 140 ahora, en las mismas 36 carreras. Las pistas no cambian.

**La sombra parecía correr otra carrera.** El tránsito se ubica según la distancia de cada jugador. Ahora la sombra se dibuja donde queda igual respecto de los autos que la rodean; la diferencia de tiempo sigue siendo la real. Cuadros con la sombra encima de un auto: 624 antes, 58 ahora, de 16.652. **Decisión propia, sin fuente.**

## 22/12/2026 · Toques sin querer en la curva y deslizamiento (pedido de Lutte)

- El círculo se abre apagado y con la aguja quieta durante 0,7 s; en ese tiempo los toques no cuentan. Lutte propuso entre 0,5 y 1 s. Después hay 2 segundos para tocar cualquier parte de la pantalla, también donde está Pausa. Regla ya registrada abajo: evitar eventos repentinos y dar más tiempo (Game Accessibility Guidelines; Gile, 2015).
- Cada deslizamiento mueve 1 carril, hasta levantar el dedo. El comportamiento anterior queda en Opciones, "Deslizar sin soltar", apagado. **Decisión de Lutte.**

## 22/12/2026 · Diseño inicial

**¿Cómo se agrega la curva sin sorprender a quien solo toca izquierda y derecha?**
- La guía de accesibilidad pide evitar eventos repentinos e inesperados. Game Accessibility Guidelines, sin fecha en la página [V] https://gameaccessibilityguidelines.com/full-list/ → la curva se avisa tres veces: cartel al costado, flechas pintadas en el asfalto y dos pitidos. El tránsito desaparece antes de que se abra el círculo.
- Un aviso en el centro de la pantalla obliga a repartir la atención entre la acción y el aviso. Leach, *Seeing Circles*, 2010 [V] https://gamedeveloper.com/design/seeing-circles → durante el círculo no hay nada que esquivar, y el círculo va cerca del auto.
- Dar más tiempo para reaccionar. Gile, *Fixing QTE*, 2015 [V] https://gamedeveloper.com/design/fixing-qte → 2 segundos activos, más de una vuelta y media de aguja.
- No agregar un gesto nuevo: cualquier toque, en cualquier lugar, frena la aguja. Los primeros toques no cuentan, por si venían de un cambio de carril. **Decisión propia, sin fuente.**
- No depender solo del color (misma guía de accesibilidad [V]) → la zona verde es más ancha, tiene borde blanco y una estrella.

**¿Cuántas opciones lleva el menú principal?**
- Reducir opciones, agruparlas y destacar una recomendada; la sobrecarga afecta sobre todo a quien recién llega. Tilford, *Spoiled for choice*, 2016 [V] https://www.gamedeveloper.com/design/spoiled-for-choice-the-psychology-of-choice-overload-in-games-and-how-to-avoid-it → un solo botón amarillo por pantalla, que siempre es lo que sigue. CORRER abre directo el nivel pendiente. Debajo hay 4 opciones iguales entre sí.
- El rival se elige solo (la sombra propia, o quien está justo arriba en el Ranking). Se deduce de lo anterior: una decisión menos antes de correr.

**¿Íconos solos o con texto?**
- Casi ningún ícono es universal; la etiqueta tiene que estar siempre visible. Harley, NN/g, 2014 [V] https://www.nngroup.com/articles/icon-usability/ → las 4 secciones llevan ícono y nombre. Van sin texto solo volver, pausa, opciones, jugar y las monedas, por convención del género (**decisión propia, sin fuente**).

**¿Dónde van los botones y de qué tamaño?**
- El 49 % sostiene el celular con una mano. Hoober, 2013 [V] https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php → lo que se toca seguido va abajo; lo que solo se mira, arriba.
- Mínimo de 44 × 44 px. WCAG 2.1, criterio 2.5.5 [V] https://www.w3.org/WAI/WCAG21/Understanding/target-size.html → medido en 390 × 844 y 360 × 600: ningún botón baja de 43 px.

**¿Hace falta tutorial?**
- Los tutoriales no cambiaron nada en juegos simples. Andersen y otros, CHI 2012 [M] https://grail.cs.washington.edu/projects/game-abtesting/chi2012/ → es una carrera de 25 segundos que se frena sola en cada gesto nuevo, con una frase corta y una mano que lo muestra. Se puede omitir.
- Cada vehículo nuevo abre su nivel solo, sin explicación escrita. George Fan, GDC 2012 [M].

**¿Cómo hay ranking sin servidor?**
- Un ranking necesita que todos corran lo mismo: por eso la carrera aleatoria es la Carrera del día (idea de Lutte).
- Las sombras permiten competir sin coincidir en el horario. Real Racing 3 usó algo similar en 2013 (visto en resultados de búsqueda de Pocket Gamer, no leí la nota completa).
- Reparto de tiempos entre jugadores y verificación rejugando los toques: **decisión propia, sin fuente**.

**El tuning no cambia la velocidad.** Si la cambiara, el Ranking premiaría monedas y no manejo. **Decisión propia, sin fuente.**

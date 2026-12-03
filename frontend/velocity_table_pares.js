ModernScreen.disablePredictive("All");
// Si se activa, mostrara mensajes de la funcion mostrarValorDebug
var modoDebug = false;

// Decide si la ultima fila con texto-input en una lista o formulario debe mostrarse en el footer
var mostrarUltimoInputEnFooter = true;

// Muestra la leyenda debajo de los botones de funciones F1, F2,...
var mostrarLeyendaBotonesFuncion = false;

// Divide las filas en columnas pares
var mostrarVistaEnColumnasPares = false;

// Mostrar teclado
var mostrarTeclado = false;

// Variables para el footer de botones. Se crea una tabla con tantas columnas como botones se hayan parseado

var anchoNativo = 40;
var anchoScreen = 100;

//-----------------------------------------------------------------------
function parseScreen(screen) {

    var headerText = screen.getTextAt(0, 0, anchoNativo);
    var prefix = screen.getTextAt(0, 0, 3).trim();
    var footerText = screen.getTextAt(11, 0, anchoNativo);

    if (prefix === "MU#") {
        addHeader(screen, headerText);
        generateMenu(screen);
        addFooterOnlyText(screen, footerText);
    } else if (prefix === "M0#" || prefix === "ME#" || prefix === "MW#") {
        addHeader(screen, headerText);
        generateMensaje(screen);
        addFooter(screen, footerText, 11);
    } else if (prefix === "MC#") {
        addHeader(screen, headerText);
        generateMensajeConfirmacion(screen);
        addFooter(screen, footerText, 11);
    } else if (prefix === "L2#" || prefix === "L3#") {
        // Listado sin indice de seleccion
        addHeader(screen, headerText);
        generateSeleccionByListado(screen);
        addFooter(screen, footerText, 11);
    } else {
        var text = getFullScreenText(screen, 11)

        // Condición A: ¿Tiene el prefijo un '#' en cualquier posición?
        var tieneHashEnPrefijo = (prefix.indexOf("#") !== -1);

        // Condición B: ¿Tiene caracteres especiales en el cuerpo?
        var tieneSimbolos = (text.indexOf("[") !== -1 ||
            text.indexOf("]") !== -1 ||
            text.indexOf("<") !== -1 ||
            text.indexOf(">") !== -1);

        // Si NO tiene # Y NO tiene símbolos, la consideramos limpia
        var pantallaLimpia = (!tieneHashEnPrefijo && !tieneSimbolos);
        if (pantallaLimpia) {
            addHeader(screen, headerText);
            generateDefaultScreen(screen);
            addFooter(screen, footerText, 11);
        } else {
            addHeader(screen, headerText);
            var ultimaFila = motorModernizacionUniversal(screen);
            //Le pasamos la ultima fila al footer para que la añada (por si es un input de confirmación)
            addFooter(screen, footerText, 11, ultimaFila);
        }
    }
    if (mostrarTeclado)
        mostrarTecladoConstante();
}

function mostrarTecladoConstante() {
      setTimeout(function() {
            Keyboard.toggleVisible(true);
        }, 150);
}

function addHeader(screen, headerText) {
    // Si el 3er carácter (índice 2) es #, quitamos los 3 primeros
    if (headerText && headerText.length >= 3 && headerText.charAt(2) === "#") {
        headerText = headerText.substring(3);
    }

    if (!headerText || headerText.trim() === "") {
        headerText = "Terminal TRF";
    } else {
        headerText = headerText.trim();
    }

    var header = screen.createHeader(0, 0, headerText);
    screen.add(header);
}

function generateDefaultScreen(screen) {
    var row, rowText, label;
    for (row = 1; row < 10; row++) {
       rowText = screen.getTextAt(row, 0, anchoNativo).trimEnd();
       // Verificamos que rowText exista y no sea solo espacios
       if (rowText && rowText.trim() !== "") {
           // Creamos la etiqueta de texto
           label = screen.createDataLabel(row, 0, rowText.trim());
           screen.add(label);
       }
    }
}

function generateDefaultScreenLista(screen) {
    var row, rowText, label;
    for (row = 1; row < 9; row++) {
        rowText = screen.getTextAt(row, 0, anchoNativo).trimEnd();
        // Verificamos que rowText exista y no sea solo espacios
        if (rowText && rowText.trim() !== "") {
            // Creamos la etiqueta de texto
            label = screen.createDataLabel(row, 0, rowText.trim());
            screen.add(label);
        }
    }
}

//-----------------------------------------------------------------------
function generateMenu(screen) {

    var caption, command, table, row;

    // Create the list of menu buttons
    for (row = 1; row < 10; row++) {

        // Add a button with the line details as caption, then add the description line below it
        caption = screen.getTextAt(row, 0, anchoNativo).trim();
        command = screen.getTextAt(row, 0, 1);

        if (caption !== "") {
            // CAMBIO: Usamos createMenuItem en lugar de createButton
            var item = screen.createMenuItem(row, 0, caption, command);
            item.id = "item_row_" + row;
            // Los MenuItems también aceptan colores
            //item.backgroundColor = "#0000FF";
            //item.color = "#FFFFFF";
            screen.add(item);
        }
    }
}

function generateMensaje(screen) {

    // Un terminal estándar suele tener 24 o 25 filas
    // 2. Recorremos las filas del cuerpo del mensaje
    var row, rowText, label;
    for (row = 1; row < 10; row++) {

        rowText = screen.getTextAt(row, 0, anchoNativo).trimEnd();

        // Verificamos que rowText exista y no sea solo espacios
        if (rowText && rowText.trim() !== "") {
            // Creamos la etiqueta de texto
            label = screen.createDataLabel(row, 0, rowText.trim());
            screen.add(label);
        }
    }
}

/**
 * GESTIONA PANTALLAS TIPO CONFIRMACIÓN (PREGUNTA + INPUT FINAL ENTRE CORCHETES)
 */
function generateMensajeConfirmacion(screen) {
    var row, rowText;

    for (row = 1; row <= 10; row++) {
        rowText = screen.getTextAt(row, 0, anchoNativo);
        if (!rowText || rowText.trim() === "") continue;

        // Comprobamos si la línea contiene la estructura de decisión con corchetes [X]
        var tieneCampoConfirmacion = (rowText.indexOf("[") !== -1 && rowText.indexOf("]") !== -1);

        if (tieneCampoConfirmacion) {
            var filaContenedor = screen.createSpanGroup();
            filaContenedor.width = "100%";

            var posAbrir = rowText.indexOf("[");
            var posCerrar = rowText.indexOf("]");

            // 1. Procesamos y acotamos el texto descriptivo izquierdo antes del corchete
            var textoPrevio = rowText.substring(0, posAbrir);
            if (textoPrevio !== "") {
                var label = screen.createDataLabel(row, 0, textoPrevio);
                label.fontFamily("monospace");
                label.width = textoPrevio.length + "ch";
                filaContenedor.add(label);
            }

            // 2. Calculamos la longitud real del valor por defecto dentro de los corchetes
            var valorPorDefecto = rowText.substring(posAbrir + 1, posCerrar);
            var anchoCampo = valorPorDefecto.length > 0 ? valorPorDefecto.length : 1;

            // 3. Inyectamos el componente Field en su coordenada nativa (posAbrir + 1)
            var inputConfirmacion = screen.createField(row, posAbrir + 1, anchoCampo);
            inputConfirmacion.width = anchoCampo + "ch";
            inputConfirmacion.fontFamily("monospace");
            // Le asignamos el foco automático para agilizar la interacción del operario
            inputConfirmacion.command = "{focus:" + row + "," + (posAbrir + 1) + "}";

            filaContenedor.add(inputConfirmacion);
            filaContenedor.alignRight();

            var footerBotones = screen.createFooter(row, 0);
            footerBotones.add(filaContenedor);
            screen.add(footerBotones);

        } else {
            // Si es texto plano (la pregunta), se añade como una etiqueta estándar

            var labelTexto = screen.createDataLabel(row, 0, rowText.trim());
            screen.add(labelTexto);
        }
    }
}

function generateSeleccionByListado(screen) {
    var row, rowText;
    var filasConTexto = 0;
    for (row = 1; row <= 10; row++) {
        rowText = screen.getTextAt(row, 0, anchoNativo);
        if (rowText && rowText.trim() !== "") {
            filasConTexto++;
        }
    }
    if (filasConTexto === 0) return;
    var tablaListado = screen.createTable(1, 0, filasConTexto, 1);
    tablaListado.width = "100%";
    var celdaActual = 0;
    for (row = 1; row <= 10; row++) {
        rowText = screen.getTextAt(row, 0, anchoNativo);
        if (!rowText || rowText.trim() === "") continue;

        var anchoReal = rowText.length;
        var field = screen.createField(row, 0, anchoReal);

        field.width = (anchoReal > 0 ? anchoReal : 1) + "ch";
        field.fontFamily("monospace");
        field.backgroundColor(242, 244, 242, 255);
        field.command = "{focus:" + row + ",0}";

        tablaListado.addToCell(field, celdaActual, 0);
        celdaActual++;
    }
    screen.add(tablaListado);
}

function motorModernizacionUniversal(screen) {
    // El bucle recorre estrictamente el cuerpo (filas 1 a 10), garantizando que la 11 queda libre
    var ultimaFila;
    // Primero calculamos cual va a ser la última fila con contenido
    var ultimaFilaTexto = 1;
    for (var r = 1; r <= 10; r++) {
        var rowText = screen.getTextAt(r, 0, anchoNativo).trimEnd();
        if (!rowText || rowText.trim() === "") continue;
        ultimaFilaTexto = r;
    }
    //mostrarValorDebug(screen, "ultimaFilaTexto: " + ultimaFilaTexto)
    var inputEncontrado = false;
    for (var r = 1; r <= 10; r++) {
        var rowText = screen.getTextAt(r, 0, anchoNativo).trimEnd();
        if (!rowText || rowText.trim() === "") continue;

        var tokens = tokenizarFila(screen, rowText);
        var filaEnFooter = false;
        if (r == ultimaFilaTexto && !inputEncontrado) {
            // Si no hay ningún input en las filas anteriores pero la última fila tiene un texto y un input, la sacamos al footer
            var tokenTexto = 0;
            var tokenInput = 0;
            for (var i = 0; i < tokens.length; i++) {
                var token = tokens[i];
                if (token.tipo === "TEXTO")
                    tokenTexto = tokenTexto + 1;
                else if (token.tipo === "INPUT")
                    tokenInput = tokenInput + 1;
            }
            if (tokenTexto == 1 && tokenInput == 1)
                filaEnFooter = true;
        }

        // if (r == ultimaFilaTexto && !inputEncontrado) {
        //         filaEnFooter = true;
        // }

        var filaContenedor = renderizarFila(screen, tokens, r, filaEnFooter);
        if (r != ultimaFilaTexto || inputEncontrado || !mostrarUltimoInputEnFooter)
            screen.add(filaContenedor);
        ultimaFila = filaContenedor;

        // Recorremos los tokens de la fila para ver si tiene un INPUT.
        // Esto es para comprobar si es un formulario con una opción única de entrada y mostrarla en el footer
        if (!inputEncontrado && r != ultimaFilaTexto) {
            for (var i = 0; i < tokens.length; i++) {
                var token = tokens[i];
                if (token.tipo === "INPUT")
                    inputEncontrado = true;
            }
    }
}
    if (inputEncontrado || !mostrarUltimoInputEnFooter)
        ultimaFila = null;
    return ultimaFila;
}

/**
 * TOKENIZADOR FINAL BLINDADO (Basado en bloques nativos para Velocity)
 */
function tokenizarFila(screen, rowText) {
    var tokens = [];

    // 1. Filtro rápido de seguridad para las líneas de guiones divisores "--------"
    if (/^-{4,}$/.test(rowText.trim())) {
        return tokens;
    }

    var colIndex = 0;

    while (colIndex < rowText.length) {
        var char = rowText.charAt(colIndex);

        // =========================================================================
        // CASO 1: ENCONTRAMOS UN CARÁCTER DE APERTURA (< o [)
        // =========================================================================
        if (char === "[" || char === "<") {
            var cierre = (char === "[") ? "]" : ">";
            var posCierre = rowText.indexOf(cierre, colIndex);

            // Buscamos si hay otra apertura antes del cierre (Encabalgamiento)
            var proximaAperturaInput = rowText.indexOf("[", colIndex + 1);
            var proximaAperturaDato = rowText.indexOf("<", colIndex + 1);

            var proximaApertura = -1;
            if (proximaAperturaInput !== -1 && proximaAperturaDato !== -1) {
                proximaApertura = Math.min(proximaAperturaInput, proximaAperturaDato);
            } else {
                proximaApertura = (proximaAperturaInput !== -1) ? proximaAperturaInput : proximaAperturaDato;
            }

            // REGLA DE CORRECCIÓN: Si el cierre real no existe (-1) O está DESPUÉS de otra apertura nueva,
            // significa que el texto pisó el cierre original. Activamos el cierre virtual.
            if (posCierre === -1 || (proximaApertura !== -1 && posCierre > proximaApertura)) {
                // El campo se rompe justo donde empieza el siguiente, o en el fin de la línea
                posCierre = (proximaApertura !== -1) ? proximaApertura : rowText.length;

                tokens.push({ tipo: "DELIM_ABRIR", inicio: colIndex, texto: char });
                tokens.push({
                    tipo: (char === "[") ? "INPUT" : "DATO",
                    inicio: colIndex,
                    texto: rowText.substring(colIndex + 1, posCierre)
                });
                tokens.push({ tipo: "DELIM_CERRAR", inicio: posCierre, texto: cierre });

                // Mover puntero justo al inicio de la anomalía/siguiente campo
                colIndex = posCierre;
            }
            // FLUJO NORMAL: El campo cierra de manera limpia y natural
            else {
                tokens.push({ tipo: "DELIM_ABRIR", inicio: colIndex, texto: char });
                tokens.push({
                    tipo: (char === "[") ? "INPUT" : "DATO",
                    inicio: colIndex,
                    texto: rowText.substring(colIndex + 1, posCierre)
                });
                tokens.push({ tipo: "DELIM_CERRAR", inicio: posCierre, texto: cierre });

                colIndex = posCierre + 1;
            }
        }
            // =========================================================================
            // CASO 2: TEXTO PLANO / ETIQUETAS FIJAS DEL ERP
        // =========================================================================
        else {
            var inicioT = colIndex;

            // Avanzamos en bloque buscando la siguiente apertura legítima
            while (colIndex < rowText.length && rowText.charAt(colIndex) !== "[" && rowText.charAt(colIndex) !== "<") {
                colIndex++;
            }

            var textoOriginal = rowText.substring(inicioT, colIndex);

            // ATENCIÓN PARIENTE: Eliminamos la limpieza radical de "-" y "/" que rompía
            // etiquetas visuales y formatos complejos del Host. Solo guardamos si tiene contenido real.
            if (textoOriginal !== "") {
                tokens.push({ tipo: "TEXTO", inicio: inicioT, texto: textoOriginal });
            }
        }
    }
    return tokens;
}

/**
 * Función para renderizar una lista de tokens en un SpanGroup
 */
function renderizarFila(screen, tokens, filaIndice, filaEnFooter) {
    // var filaContenedor = screen.createSpanGroup();
    //obtenemos las columnas
    var numColumnas = 0;
    var columnasImpares = false;
    var contieneTexto = false;
    for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i];
        if (token.tipo === "DELIM_ABRIR" || token.tipo === "DELIM_CERRAR")
            continue;
        if (token.tipo === "TEXTO" && token.texto === "")
            continue;
        numColumnas++;
        if (token.tipo === "TEXTO")
            contieneTexto = true;
    }
    // Si son columnas impares, añadimos una extra para que cuadre con el resto de filas
    // Pero solo si contiene texto. Si una fila sólo tiene un componente y es un input, debe ocupar todo
    if (numColumnas % 2 !== 0 && contieneTexto && numColumnas !== 1 && mostrarVistaEnColumnasPares == true) {
        numColumnas++;
        columnasImpares = true;
    }
    // mostrarValorDebug(screen, "columnas: "+numColumnas);
    var filaContenedor = screen.createTable(0,0,1,numColumnas);
    filaContenedor.width = "100%";
    filaContenedor.alignRight();
    var columnaActual=0;

    for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i];
        var componente = null;

        // mostrarValorDebug(screen, "columnaActual: "+columnaActual)
        // mostrarValorDebug(screen, "token: "+token.tipo + "-" + token.texto + "-" + token.texto.length);

        if (token.tipo === "TEXTO") {
            if (token.texto !== "") {
                componente = screen.createDataLabel(filaIndice, token.inicio, token.texto);
                componente.width = (token.texto.length - 1) + "ch";
                componente.fontFamily("monospace");
                // Si la fila va a meterse en el footer, pegamos los textos a la derecha para que estén al lado del INPUT
                if (i >= 2 || filaEnFooter)
                    componente.alignRight();
                else
                    componente.alignLeft();
                filaContenedor.addToCell(componente, 0, columnaActual);
                columnaActual++;
                // Si originalmente eran columnas impares y hay un texto en la primera, añadimos un vacio en la segunda
                if (columnasImpares && columnaActual === 1) {
                    componente = screen.createEmpty();
                    filaContenedor.addToCell(componente, 0, columnaActual);
                    columnaActual++;
                }
            }
        } else if (token.tipo === "DELIM_ABRIR") {
            // Saltamos el renderizado del símbolo < o [
            continue;
        } else if (token.tipo === "INPUT" || token.tipo === "DATO") {
            var anchoReal = token.texto.length;

            // SOLUCIÓN: Usamos token.inicio + 1 para que el input ignore la columna donde estaba el <
            componente = screen.createField(filaIndice, token.inicio + 1, anchoReal);
            componente.alignLeft();

            // Si el ancho es 0 o solo espacios, Velocity a veces se rinde.
            // Forzamos el ancho para que no colapse.
            componente.width = (anchoReal > 0 ? anchoReal : 1) + "ch";

            if (token.tipo === "INPUT") {
                componente.command = "{focus:" + filaIndice + "," + (token.inicio + 1) + "}";
            } else {
                componente.backgroundColor(242, 244, 242, 255);
            }
            componente.fontFamily("monospace");
            filaContenedor.addToCell(componente, 0, columnaActual);
            columnaActual++;
        } else if (token.tipo === "DELIM_CERRAR") {
            continue;
        }
    }
    return filaContenedor;
}

/**
 * GESTIÓN COMPLETA DEL FOOTER CON BOTONES EXPANDIDOS Y CENTRADOS
 */

function addFooterOnlyText(screen, footerText) {
    footerText = footerText.trim();
    var footer = screen.createFooter(11, 0);

    var componenteBoton = screen.createButton(11, 0, footerText, null);
    componenteBoton.fontFamily("monospace");

    // =========================================================================
    // SOLUClÓN RECTIFICADORA DE MAQUETACIÓN
    // =========================================================================
    componenteBoton.width = "100%"; // Fuerza al botón azul a ocupar toda su celda
    componenteBoton.alignCenter();  // Centra de forma real el texto interno ("Movimiento")
    footer.add(componenteBoton);
    screen.add(footer);
}

function addFooter(screen, rowText, posicionFooter) {
    addFooter(screen, rowText, posicionFooter, null)
}

function addFooter(screen, rowText, posicionFooter, filaFooter) {
    if (!rowText || rowText.trim() === "") return;

    var textoLimpio = rowText.trim();
    var primerCaracter = textoLimpio.charAt(0);

    // =========================================================================
    // CASO MODO MENSAJE: Si empieza por '@' o '#', pintamos solo el texto
    // =========================================================================
    if (primerCaracter === "@" || primerCaracter === "#") {
        // Quitamos el primer carácter (@ o #) y limpiamos espacios sobrantes
        var mensajeLimpio = textoLimpio.substring(1).trim();

        if (mensajeLimpio !== "") {
            var footerMensaje = screen.createFooter(posicionFooter, 0);
            footerMensaje.backgroundColor(220, 53, 69, 255); // Fondo rojo
            var labelMensaje = screen.createDataLabel(0, 0, mensajeLimpio);
            labelMensaje.fontFamily("monospace");
            labelMensaje.alignLeft();
            //labelMensaje.backgroundColor = "#DC3545";
            //labelMensaje.color = "#FFFFFF";
            labelMensaje.backgroundColor(220, 53, 69, 255); // Fondo rojo
            //labelMensaje.color(255, 255, 255, 255);         // Texto blanco
            footerMensaje.add(labelMensaje);
            screen.add(footerMensaje);
        }
        return; // Salimos al tratarse de un mensaje simple
    }

    // =========================================================================
    // CASO MODO BOTONES: Delega directamente en addMenuFooter
    // =========================================================================
    addMenuFooter(screen, rowText, posicionFooter, filaFooter);
}

function addMenuFooter(screen, rowText, posicionFooter, filaFooter) {
    if (!rowText || rowText.trim() === "") return;

    var leyendaBotones = "";
    var ultimoBoton = 0;

    var resultadoTokenizacion = tokenizarFooter(screen, rowText);
    var tokens = resultadoTokenizacion.tokens;
    leyendaBotones = resultadoTokenizacion.leyenda;

    var footerBotones = screen.createFooter(posicionFooter, 0);

    // Creamos la tabla asegurando que ocupe el ancho completo de la PDA
    var table = screen.createTable(0, 0, 1, tokens.length);
    table.alignCenter();  // Centra de forma real el texto interno ("Movimiento")
    table.width = "100%";

    for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i];
        if (token.tipo === "BOTON") {
            var componenteBoton = screen.createButton(posicionFooter, 0, token.texto, token.accion);
            componenteBoton.fontFamily("monospace");

            // =========================================================================
            // SOLUClÓN RECTIFICADORA DE MAQUETACIÓN
            // =========================================================================
            componenteBoton.width = "100%"; // Fuerza al botón azul a ocupar toda su celda
            componenteBoton.alignCenter();  // Centra de forma real el texto interno ("Movimiento")

            // Insertamos el botón expandido en la celda correspondiente
            table.addToCell(componenteBoton, 0, ultimoBoton);
            ultimoBoton++;
        }
    }

    // Acoplamos la leyenda oculta de comandos por debajo o en formato reducido si es necesario
    var labelLeyenda = screen.createDataLabel(0, 0, String(leyendaBotones).trim());
    labelLeyenda.fontFamily("monospace");
    labelLeyenda.fontSize(8);
    labelLeyenda.alignRight();

    // Si nos ha llegado una fila a incluir en el footer, la incluimos
    if (filaFooter != null)
        footerBotones.add(filaFooter);

    footerBotones.add(table);
    if(mostrarLeyendaBotonesFuncion==true){
        footerBotones.add(labelLeyenda);
    }

    screen.add(footerBotones);
}

function tokenizarFooter(screen, rowText) {
    var tokens = [];
    var leyendaLocal = "";

    if (!rowText || rowText.trim() === "") {
        return { tokens: tokens, leyenda: "" };
    }

    // Expresión regular con \b para detectar comandos del 1 al 8 (o ESC) sin consumir espacios
    var regexDelimitador = /\b(F?[1-8]|ESC)\s*([.\-,])?/gi;

    var matches = [];
    var match;

    // 1. Localizamos las posiciones exactas de los comandos
    while ((match = regexDelimitador.exec(rowText)) !== null) {
        matches.push({
            index: match.index,
            numComando: match[1],
            separador: match[2] || ""
        });
    }

    // 2. Procesamos el contenido de cada bloque
    for (var i = 0; i < matches.length; i++) {
        var matchActual = matches[i];
        var posInicioComando = matchActual.index;

        var posFinTexto = (i + 1 < matches.length) ? matches[i + 1].index : rowText.length;
        var bloqueCompleto = rowText.substring(posInicioComando, posFinTexto).trim();

        // Aislar el texto descriptivo quitando el comando/prefijo y su separador
        var prefijoAQuitar = matchActual.numComando + matchActual.separador;
        var textoDescriptivo = "";

        if (bloqueCompleto.toUpperCase().indexOf(prefijoAQuitar.toUpperCase()) === 0) {
            textoDescriptivo = bloqueCompleto.substring(prefijoAQuitar.length).trim();
        } else {
            textoDescriptivo = bloqueCompleto.substring(matchActual.numComando.length).trim();
        }

        // Limpiamos puntuaciones sobrantes del texto descriptivo
        var textoSinPrefijo = textoDescriptivo.replace(/^[.\-,]+|[.\-,]+$/g, "").trim();

        // FILTRO: Si no hay texto descriptivo válido, descartamos la opción
        if (textoSinPrefijo === "") {
            continue;
        }

        var comandoUpper = matchActual.numComando.toUpperCase();
        var prefijoBoton = "";
        var prefijoLeyenda = "";
        var accion = "";

        // Determinamos el formato según si es ESC o un número/F
        if (comandoUpper === "ESC") {
            prefijoBoton = "ESC";
            prefijoLeyenda = "ESC";
            accion = "{hex:001B}";
        } else {
            var numeroSolo = comandoUpper.replace(/\D/g, "");
            prefijoBoton = numeroSolo;         // Para el botón: "1", "2"
            prefijoLeyenda = "F" + numeroSolo; // Para la leyenda descriptiva: "F1", "F2"
            accion = "{" + (comandoUpper.indexOf("F") === 0 ? comandoUpper : "F" + numeroSolo) + "}";
        }

        // Texto visual del Botón SIN espacio (ej: "1-Todas")
        var textoBoton = prefijoBoton + "-" + textoSinPrefijo;

        // Texto para la Línea Descriptiva / Leyenda (ej: "F1-Todas")
        leyendaLocal += (leyendaLocal !== "" ? " " : "") + prefijoLeyenda + "-" + textoSinPrefijo;

        tokens.push({
            tipo: "BOTON",
            inicio: posInicioComando,
            texto: textoBoton,
            accion: accion
        });
    }

    return { tokens: tokens, leyenda: leyendaLocal.trim() };
}

function getFullScreenText(screen, maxRows) {
    var rows = maxRows || 10;
    var fullText = "";
    // Arranca en 1 para omitir los prefijos nativos del Host
    for (var i = 1; i < rows; i++) {
        var rowText = screen.getTextAt(i, 0, anchoNativo).trimEnd();
        if (rowText && typeof rowText === "string") {
            fullText += rowText.trim();
        }
    }
    return fullText;
}

/**
 * Función para filtrar tokens que no aportan valor visual (- o /)
 */
function filtrarTokens(listaTokens) {
    var resultado = [];
    for (var i = 0; i < listaTokens.length; i++) {
        var contenido = listaTokens[i].texto.trim();
        // Solo añadimos si no es exclusivamente "-" o "/"
        if (contenido !== "-" && contenido !== "/") {
            resultado.push(listaTokens[i]);
        }
    }
    return resultado;
}

/**
 * MUESTRA EL TEXTO ENVIADO COMO HEADER PARA PODER HACER DEBUG
 */
function mostrarValorDebug(screen, texto) {
    if (modoDebug) {
        var header = screen.createHeader(0, 0, texto);
        header.fontSize(6);
        screen.add(header);
    }
}

//-----------------------------------------------------------------------
// Create the screens dynamically
//-----------------------------------------------------------------------
WLEvent.on("ParseScreen", parseScreen);

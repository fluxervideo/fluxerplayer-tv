// FluxerPlayer: tema Fluxer, con los colores de la web de Fluxer.
const TEXT = '#FFF1F0FF';
const VIOLET = '#FF7B6BFF';
const LILAC = '#FFA99BFF';
const WHITE = '#FFFFFFFF';

export const fluxerThemeSpec = {
	schemaVersion: 2,
	id: 'fluxer',
	displayName: 'Fluxer',
	book: {background: '#FF030617', accent: VIOLET, primaryText: TEXT},
	colors: {
		background: '#FF030617', onBackground: TEXT, surface: '#FF070914', onSurface: TEXT,
		surfaceVariant: '#FF141634', scrim: '#CC02030C', accent: VIOLET, onAccent: WHITE,
		buttonNormal: '#FF17193A', buttonFocused: VIOLET, buttonDisabled: '#FF0E1026', buttonActive: VIOLET,
		onButtonNormal: TEXT, onButtonFocused: WHITE, onButtonDisabled: '#FF5C6078',
		inputBackground: '#FF09090B', inputFocused: '#FF11132A', inputBorder: '#FF2A2C45', inputBorderFocused: '#FF8B7CF8',
		rangeTrack: '#FF24264A', rangeProgress: VIOLET, rangeThumb: LILAC, seekbarBuffered: '#805F5A9E',
		badgeBackground: '#FF645FFF', onBadge: WHITE, badgeUnplayed: VIOLET, badgeWatched: '#FF22C55E',
		recordingActive: '#FFEF4444', recordingScheduled: '#FFF59E0B', error: '#FFEF4444', accentSecondary: '#FF8C52FF'
	},
	borders: {
		cardBorder: {color: '#00000000', width: 1},
		chipBorder: {color: '#668C7CF8', width: 1},
		focusBorder: {color: LILAC, width: 2},
		cardRadius: 8, chipRadius: 999, chipBackground: '#1F8C52FF',
		focusGlow: [{color: '#66A99BFF', blurRadius: 12, spreadRadius: 0, offsetX: 0, offsetY: 0}]
	},
	// Al volver a elegir el tema, los estilos de siempre.
	layout: {
		global: {
			navbarPosition: 'left', topNavbarStyle: 'classic', sidebarStyle: 'classic', homeRowsStyle: 'carousel',
			mediaBarMode: 'moonfin', detailScreenStyle: 'frost', libraryStyle: 'classic', musicLibraryStyle: 'immersive',
			bookLibraryStyle: 'bookstore', calendarStyle: 'agenda', homeBackdropStyle: 'fullScreen',
			detailsBackdropEnabled: true, detailsScreenBlur: '10', browsingBlur: '10', detailExpandedTabs: true, posterSize: 'medium'
		},
		tv: {mediaBarMode: 'fluxer'},
		mobile: {navbarPosition: 'bottom', bottomNavbarStyle: 'strip', homeRowsStyle: 'v1', detailScreenStyle: 'modern'}
	}
};

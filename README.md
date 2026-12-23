# Filmstory

A visual presentation of your film data

## Introduction

While anticipating Letterboxd's Year in Review, I saw that Pro/Patron members have access to more stats regarding their viewing habbits. Since Letterboxd allows you to export your data on CSV form, I wanted to see whether I could do something with that.

## Contents

### All-time

As the title says, this page analyses all your Letterboxd data, from Day 1 to now (or whenever you exported your data).

#### Header

The header contains your top 4 films, some other profile info and some stats. Specifically:

- Total films watched
- Total films rated
- The average rating of all your rated films
- Total hours watched
- How many different directors you have watched
- Countries you have watched a film from
- Your biggest streak (how many days in a row you have watched a film)
- How many times you have watched 2 or more films in one day

#### Your highest-rated films

This section contains the films you have rated the highest, aka your 5-star films. They are presented as a carousel.

#### Your most rewatched

This section contains the 8 films you have watched the most times.

#### By year

This section shows you how many films you've watched each year, along with some extra stats:

- Busiest month (the month you've watched the most films)
- Busiest week (the week you've watched the most films)
- Most days in a row
- Days with 2+ films

#### Milestones

This section contains your milestone films. Specifically your first, your last (or rather latest) and then every 50th film is treated as a milestone.

#### Your highest-rated decades

This section shows you your average rating for each decade, showing you your top one. We only take into consideration decades you have watched 4 or more films.

#### Genres, countries and languages

This one shows you your most-watched and highest-rated genres, countries and languages.

#### Directors and Cast

Those two sections show you your top 8 most-watched and highest-rated directors and actors. You can also see your top 4 rated films from each director.

#### Crew and studios

Similarly, you can see your most-watched and highest-rated writers, cinematographers, musicians and studios.

#### Filters and ratings

In this section you can see how many films you have rated with each possible rating. You can also filter based on whether you rewatched or reviewed a film or whether you watched a film the year it got released or not

(Note: The release year may not be 100% accurate as there are festival screenings and sometimes a film gets delayed in some countries)

#### World Map

In this section you can see how many countries you have watched a film from. There is also a map showing you each country you have watched a film from with colours.

#### Film Extremes

A section where you can see the newest (most recently-released), oldest, longest and shortest (not counting short films) films you have watched.

### By year

Similar to the all-time, but per year.

### Films

All films you have watched.

### Directors

All directors you have watched at least one film from.

### Cast

All cast members you have watched at least one film from.

### Calendar

A visual presentation for how many films you have watched each day.

### Ratings

A visual presentation of how many films you have given a rating per year you watched.

### World

Similarly to the World section in the all-time, in this section you can see how many countries you have watched a film from, along with a map showing you each country you have watched a film from with colours. You can also see which countries you have not watched a film from. By clicking a country, you're taken to Letterboxd's page showing you films produced in that country.

### Watchlist

A list of all films on your watchlist. Comes with handy filters and a film picker.

## Background films

Each section uses a film image as its backdrop (`backdrop`, falling back to `posterLarge`, then `poster`). A film is never reused as a backdrop: once it appears as the header or a section backdrop it is skipped everywhere else. If a rule has no eligible unused film, a random unused film from the scope is used.

- **All-time header:** the selected favourite is the backdrop (first favourite by default; click another to select it, hover to preview). All four favourites are reserved for the header, so none can appear as a section backdrop in All time.
- **By year header:** a random film tied for the highest rating in that year. Favourites can appear in year sections.

| Section | Backdrop film |
| --- | --- |
| Your highest-rated films | One random unused 5★ film |
| Your most rewatched | Film with the most viewings/rewatches (random among ties) |
| By year / By week | Random tied busiest diary day → highest-rated film of that day (random among ties) |
| Milestones | Every 50th diary film (50, 100, 150…) or the first diary film, random; if there are no 50-multiples, the last two diary entries |
| Your highest-rated decades (All time) | Highest-ranked decade with 4+ films (by average rating, ties random) → its highest-rated film |
| Genres, countries & languages | Top genre by the active ranking → highest-rated film of that genre |
| Directors | Top director by the active ranking → highest-rated film by that director |
| Cast | Top cast member by the active ranking → highest-rated film with that actor |
| Crew & studios | Top studio (or composer, cinematographer, writer if there are no studios) by the active ranking → its highest-rated film |
| Filters & ratings | Highest-rated unused film in the scope (random among ties) |
| World map | Top country by film count (ties random) → its highest-rated film |
| Film extremes | Newest release in the scope (ties random) |
| Films watched in YYYY (By year) | Highest-rated unused film of the year (random among ties) |

For sections with **Your most watched / Your highest rated** (Genres, Directors, Cast, Crew & studios), the active toggle picks the top entity, and the two modes always use different backdrop films. Ties are shuffled on every render, so backdrops can change on reload.

## Try it

[https://whotheheckisleo.github.io/filmstory/]

Export your data from Letterboxd's settings, then drop the ZIP onto the page.

## Run it locally

Needs Node 22 or newer.

```sh
npm install
npm run dev
```

`npm test` runs the tests, and `npm run build` creates the production build.

## Credits

Filmstory is an unofficial personal project, not affiliated with Letterboxd. This product uses the TMDB API but is not endorsed or certified by TMDB.

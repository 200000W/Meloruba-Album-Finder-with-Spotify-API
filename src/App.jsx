import "./App.css";
import {
  FormControl,
  InputGroup,
  Container,
  Button,
  Card,
  Row,
  Spinner,
  Alert,
} from "react-bootstrap";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";

const clientId = import.meta.env.VITE_CLIENT_ID;
const clientSecret = import.meta.env.VITE_CLIENT_SECRET;

function App() {
  const [searchInput, setSearchInput] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [albums, setAlbums] = useState([]);
  const [artistName, setArtistName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Refs for debouncing
  const searchTimeoutRef = useRef(null);
  const abortControllerRef = useRef(null);

  // Get Spotify access token
  useEffect(() => {
    const fetchToken = async () => {
      try {
        const res = await fetch("https://accounts.spotify.com/api/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: `grant_type=client_credentials&client_id=${clientId}&client_secret=${clientSecret}`,
        });
        
        if (!res.ok) {
          throw new Error(`Token fetch failed: ${res.status}`);
        }
        
        const data = await res.json();
        setAccessToken(data.access_token);
        setError(null);
      } catch (err) {
        console.error("Token fetch error:", err);
        setError("Failed to authenticate with Spotify. Please refresh the page.");
      }
    };
    fetchToken();
  }, []);

  // Simple duplicate filtering
  const filterDuplicates = useCallback((albums) => {
    const seen = new Set();
    return albums.filter((album) => {
      const key = album.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, []);

  // Main search function
  const performSearch = useCallback(async (query) => {
    if (!accessToken || !query.trim()) {
      setAlbums([]);
      setArtistName("");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    // Cancel previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    try {
      // Search artists
      const artistRes = await fetch(
        `https://api.spotify.com/v1/search?q=${encodeURIComponent(
          query
        )}&type=artist&limit=10&market=US`,
        { 
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: abortControllerRef.current.signal
        }
      );

      if (!artistRes.ok) {
        throw new Error(`Artist search failed: ${artistRes.status}`);
      }

      const artistData = await artistRes.json();
      
      if (!artistData.artists.items.length) {
        setAlbums([]);
        setArtistName("");
        setError("No artists found. Try a different search term.");
        setIsLoading(false);
        return;
      }

      // Find exact match or use first result
      const artist = artistData.artists.items.find(
        (a) => a.name.toLowerCase() === query.toLowerCase()
      ) || artistData.artists.items[0];

      setArtistName(artist.name);

      // Get albums
      const albumsRes = await fetch(
        `https://api.spotify.com/v1/artists/${artist.id}/albums?include_groups=album&market=US&limit=50`,
        { 
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: abortControllerRef.current.signal
        }
      );

      if (!albumsRes.ok) {
        throw new Error(`Albums fetch failed: ${albumsRes.status}`);
      }

      const albumsData = await albumsRes.json();

      // Filter and sort albums
      const filteredAlbums = filterDuplicates(albumsData.items)
        .filter(album => album.images && album.images.length > 0)
        .sort((a, b) => new Date(b.release_date) - new Date(a.release_date));

      setAlbums(filteredAlbums);

    } catch (err) {
      if (err.name === 'AbortError') {
        return; // Request was cancelled
      }
      console.error("Search error:", err);
      setError("An error occurred while searching. Please try again.");
      setAlbums([]);
      setArtistName("");
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, filterDuplicates]);

  // Handle search input changes with debouncing
  const handleSearchChange = useCallback((e) => {
    const value = e.target.value;
    setSearchInput(value);
    
    // Clear previous timeout
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    // Only search if there's a value
    if (value.trim()) {
      searchTimeoutRef.current = setTimeout(() => {
        performSearch(value.trim());
      }, 800); // Longer delay to prevent interference
    } else {
      setAlbums([]);
      setArtistName("");
      setIsLoading(false);
      setError(null);
    }
  }, [performSearch]);

  // Handle search button click
  const handleSearchClick = useCallback(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    if (searchInput.trim()) {
      performSearch(searchInput.trim());
    }
  }, [searchInput, performSearch]);

  // Handle Enter key press
  const handleKeyDown = useCallback((e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSearchClick();
    }
  }, [handleSearchClick]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Memoized album cards
  const albumCards = useMemo(() => {
    return albums.map((album) => (
      <Card
        key={album.id}
        style={{
          backgroundColor: "white",
          margin: "10px",
          borderRadius: "5px",
          width: "200px",
          marginBottom: "30px",
        }}
      >
        <Card.Img
          src={album.images[0]?.url || ""}
          alt={`${album.name} cover`}
          style={{ 
            width: "200px", 
            height: "200px",
            objectFit: "cover",
            borderRadius: "4%"
          }}
        />
        <Card.Body>
          <Card.Title
            style={{
              whiteSpace: "normal",
              fontWeight: "bold",
              fontSize: "16px",
              marginTop: "10px",
              color: "black",
            }}
          >
            {album.name}
          </Card.Title>
          <Card.Text style={{ color: "black", fontSize: "14px" }}>
            Release Date: <br /> {album.release_date}
          </Card.Text>
          <Button
            href={album.external_urls.spotify}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              backgroundColor: "black",
              color: "white",
              fontWeight: "bold",
              fontSize: "15px",
              borderRadius: "5px",
              padding: "10px",
              width: "100%",
              border: "none",
            }}
          >
            Album Link
          </Button>
        </Card.Body>
      </Card>
    ));
  }, [albums]);

  return (
    <>
      {/* Search Box */}
      <Container style={{ marginTop: "20px", marginBottom: "20px" }}>
        <InputGroup>
          <FormControl
            placeholder="Search For Artist"
            type="text"
            value={searchInput}
            onChange={handleSearchChange}
            onKeyDown={handleKeyDown}
            disabled={!accessToken}
            aria-label="Search for an Artist"
            style={{
              width: "300px",
              height: "35px",
              borderWidth: "0px",
              borderRadius: "5px",
              marginRight: "10px",
              paddingLeft: "10px",
            }}
          />
          <Button 
            onClick={handleSearchClick}
            disabled={!accessToken || !searchInput.trim()}
          >
            {isLoading ? <Spinner size="sm" /> : "Search"}
          </Button>
        </InputGroup>
        
        {/* Loading indicator */}
        {isLoading && (
          <div style={{ textAlign: "center", marginTop: "10px" }}>
            <Spinner animation="border" size="sm" />
            <span style={{ marginLeft: "10px", color: "#666" }}>
              Searching for albums...
            </span>
          </div>
        )}
        
        {/* Error message */}
        {error && (
          <Alert variant="warning" style={{ marginTop: "10px" }}>
            {error}
          </Alert>
        )}
      </Container>

      {/* Artist Name */}
      {artistName && !isLoading && (
        <Container style={{ marginBottom: "20px" }}>
          <h3>{artistName}'s Albums</h3>
        </Container>
      )}

      {/* No results message */}
      {!isLoading && searchInput && albums.length === 0 && artistName && (
        <Container>
          <Alert variant="info">
            No albums found for "{artistName}". Try searching for a different artist.
          </Alert>
        </Container>
      )}

      {/* Albums Grid */}
      <Container>
        <Row
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-around",
          }}
        >
          {albumCards}
        </Row>
      </Container>
    </>
  );
}

export default App;